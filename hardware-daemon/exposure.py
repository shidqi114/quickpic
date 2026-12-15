"""
Camera exposure: ISO, shutter speed, aperture and white balance for the photos.

GET  /camera/exposure  -> {"available", "source", "choices", "current"}
POST /camera/exposure  {"iso", "shutter_speed", "aperture", "white_balance"}

Values are handed to the camera controller's photo profile, so they take effect at
the next shot inside the open camera session. An empty value means "leave it to the
camera". camera_controller.py itself is not changed: aperture, which it never sends,
is added to its list of changes here, and only once someone picks one.

Choices: on macOS they are read from the camera through gphoto2 while no camera
session is open (it would hold the USB bus), then kept. The Windows helper has no
command that lists them, so a standard Canon list is offered; values the body does
not support are refused at the shot and the photo is taken as-is.
"""

import subprocess
import threading
from typing import Dict, List, Optional

from fastapi import APIRouter
from pydantic import BaseModel

FIELDS = ("iso", "shutter_speed", "aperture", "white_balance")
GPHOTO_KEYS = {
    "iso": "iso",
    "shutter_speed": "shutterspeed",
    "aperture": "aperture",
    "white_balance": "whitebalance",
}
STANDARD: Dict[str, List[str]] = {
    "iso": ["Auto", "100", "125", "160", "200", "250", "320", "400", "500", "640", "800",
            "1000", "1250", "1600", "2000", "2500", "3200", "4000", "5000", "6400"],
    "shutter_speed": ["1/4000", "1/2000", "1/1000", "1/500", "1/250", "1/200", "1/160",
                      "1/125", "1/100", "1/60", "1/50", "1/30", "1/15", "1/8", "1/4",
                      "0.5", "1"],
    "aperture": ["1.8", "2", "2.8", "3.5", "4", "4.5", "5", "5.6", "6.3", "7.1", "8",
                 "9", "10", "11", "13", "16", "22"],
    "white_balance": ["Auto", "Daylight", "Shade", "Cloudy", "Tungsten", "Fluorescent", "Flash"],
}
# Choices that make no sense for a booth photo.
SKIP = {"bulb", "implicit auto", ""}

_EMPTY_DEFAULT = {"iso": "Auto", "white_balance": "Auto", "shutter_speed": ""}


def parse_get_config(text: str) -> Dict[str, object]:
    """Reads `gphoto2 --get-config <key>` output: current value and choices."""
    current, choices = "", []
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("Current:"):
            current = line[len("Current:"):].strip()
        elif line.startswith("Choice:"):
            parts = line.split(" ", 2)
            if len(parts) == 3:
                choices.append(parts[2].strip())
    return {"current": current, "choices": choices}


def clean_choices(values: List[str]) -> List[str]:
    out: List[str] = []
    for v in values:
        low = v.strip().lower()
        if low in SKIP or low.startswith("unknown") or v in out:
            continue
        out.append(v)
    return out


class ExposureRequest(BaseModel):
    iso: Optional[str] = None
    shutter_speed: Optional[str] = None
    aperture: Optional[str] = None
    white_balance: Optional[str] = None


class Exposure:
    def __init__(self, cam):
        self.cam = cam
        self.aperture = ""
        self._choices: Optional[Dict[str, List[str]]] = None
        self._read_lock = threading.Lock()
        self._wrap_config_changes()

    # -- aperture, which the controller does not send by itself ----------------
    def _wrap_config_changes(self):
        cam = self.cam
        original = cam._config_changes

        def with_aperture(cfg):
            changes = original(cfg)
            ap = self.aperture
            if ap and cam._applied_config.get("aperture") != ap \
                    and cam._rejected_config.get("aperture") != ap:
                changes["aperture"] = ap
            return changes

        cam._config_changes = with_aperture

    # -- choices ---------------------------------------------------------------
    def _read_gphoto(self) -> Optional[Dict[str, List[str]]]:
        """Asks the camera for its choices. Only while no session holds the bus."""
        cam = self.cam
        if cam._session_running() or cam._capturing:
            return None
        if not cam._usb_lock.acquire(timeout=2):
            return None
        try:
            if cam._session_running():
                return None
            cam._release_ptp_lock()
            out: Dict[str, List[str]] = {}
            try:
                import gphoto2 as gp  # the packaged app has the library, maybe not the command
                camera = gp.Camera()
                camera.init()
                try:
                    for field, key in GPHOTO_KEYS.items():
                        try:
                            w = camera.get_single_config(key)
                            values = clean_choices([w.get_choice(i) for i in range(w.count_choices())])
                        except gp.GPhoto2Error:
                            continue
                        if values:
                            out[field] = values
                finally:
                    camera.exit()
                return out or None
            except ImportError:
                pass
            for field, key in GPHOTO_KEYS.items():
                res = subprocess.run(["gphoto2", "--get-config", key],
                                     capture_output=True, text=True, timeout=8)
                if res.returncode != 0:
                    continue
                values = clean_choices(parse_get_config(res.stdout)["choices"])
                if values:
                    out[field] = values
            return out or None
        except Exception as e:
            print(f"[Exposure] Could not read camera choices: {e}")
            return None
        finally:
            cam._usb_lock.release()

    def choices(self) -> Dict[str, object]:
        if self.cam.driver == "gphoto2":
            with self._read_lock:
                if self._choices is None:
                    self._choices = self._read_gphoto()
            if self._choices:
                return {"source": "camera", "choices": self._choices}
        return {"source": "standard", "choices": STANDARD}

    # -- values ----------------------------------------------------------------
    def current(self) -> Dict[str, str]:
        cfg = self.cam.flash_capture_config
        return {
            "iso": "" if cfg.get("iso") == "Auto" else cfg.get("iso", ""),
            "shutter_speed": cfg.get("shutter_speed", ""),
            "aperture": self.aperture,
            "white_balance": "" if cfg.get("white_balance") == "Auto" else cfg.get("white_balance", ""),
        }

    def apply(self, req: ExposureRequest) -> Dict[str, str]:
        given = {f: getattr(req, f) for f in FIELDS if getattr(req, f) is not None}
        if "aperture" in given:
            self.aperture = given.pop("aperture").strip()
            self.cam._rejected_config.pop("aperture", None)
        settings = {f: (v.strip() or _EMPTY_DEFAULT.get(f, "")) for f, v in given.items()}
        if settings:
            self.cam.update_settings("flash_capture", settings)
        return self.current()


def make_router(cam) -> APIRouter:
    router = APIRouter()
    exposure = Exposure(cam)

    @router.get("/camera/exposure")
    def get_exposure(refresh: bool = False):
        status = cam.detect_camera()
        if not status.get("connected"):
            exposure._choices = None
            return {"available": False, "source": "none", "choices": {}, "current": exposure.current()}
        if refresh:
            exposure._choices = None
        return {"available": True, **exposure.choices(), "current": exposure.current()}

    @router.post("/camera/exposure")
    def set_exposure(req: ExposureRequest):
        return {"status": "success", "current": exposure.apply(req)}

    return router
