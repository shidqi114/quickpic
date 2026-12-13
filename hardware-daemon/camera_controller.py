"""
Canon DSLR / Mirrorless Camera Controller (EDSDK / gphoto2 wrapper)
Supports setting ISO, Shutter Speed, and White Balance with
separate profile configurations for Live Preview vs. Flash Capture.
"""

import subprocess
import shutil
import time
import os
import sys
import threading
from typing import Dict, Any, Optional

class CanonCameraController:
    def __init__(self):
        self.is_connected = False
        self.camera_model = "Canon DSLR"
        self.use_gphoto = shutil.which("gphoto2") is not None
        self._usb_lock = threading.Lock()
        self._last_status: Optional[Dict[str, Any]] = None
        self._last_detect = 0.0
        self._last_ptp_release = 0.0

        # Camera Configuration Profiles
        self.liveview_config = {
            "iso": "1600",
            "shutter_speed": "1/60",
            "white_balance": "Auto",
            "aperture": "f/4.0"
        }

        self.flash_capture_config = {
            "iso": "100",
            "shutter_speed": "1/125",  # Studio strobe sync speed
            "white_balance": "Flash",
            "aperture": "f/8.0"
        }

        self.detect_camera()

    # ------------------------------------------------------------------
    # USB helpers
    # ------------------------------------------------------------------
    def _release_ptp_lock(self):
        """macOS auto-launches PTPCamera/ImageCapture which grabs the camera's
        USB interface and makes gphoto2 fail with 'Could not claim the USB device'."""
        if sys.platform != "darwin":
            return
        now = time.time()
        if now - self._last_ptp_release < 5:
            return
        self._last_ptp_release = now
        for proc in ("PTPCamera", "mscamerad-xpc"):
            try:
                subprocess.run(["killall", proc], capture_output=True, timeout=2)
            except Exception:
                pass

    def _canon_on_usb_bus(self) -> Optional[str]:
        """Return a Canon USB product name if one is plugged in (no driver needed)."""
        try:
            if sys.platform == "darwin":
                res = subprocess.run(["ioreg", "-p", "IOUSB", "-l", "-w", "0"],
                                     capture_output=True, text=True, timeout=4)
                # Canon USB vendor id 0x04A9 == 1193
                blocks = res.stdout.split("+-o ")
                for block in blocks:
                    if '"idVendor" = 1193' in block:
                        name = block.split("@")[0].strip() or "Canon Camera"
                        return name
            elif shutil.which("lsusb"):
                res = subprocess.run(["lsusb"], capture_output=True, text=True, timeout=3)
                for line in res.stdout.split("\n"):
                    if "04a9:" in line.lower() or "Canon" in line:
                        return line.split(" ", 6)[-1].strip() or "Canon Camera"
        except Exception:
            pass
        return None

    def _gphoto(self, args, timeout, text=True):
        with self._usb_lock:
            return subprocess.run(["gphoto2", *args], capture_output=True, text=text, timeout=timeout)

    def detect_camera(self, force: bool = False) -> Dict[str, Any]:
        """Detect connected Canon camera via USB. Results are cached for a few
        seconds so frequent UI polling does not hammer the USB bus."""
        now = time.time()
        if not force and self._last_status and now - self._last_detect < 3:
            return self._last_status

        self.use_gphoto = shutil.which("gphoto2") is not None
        status: Dict[str, Any]

        if self.use_gphoto:
            self._release_ptp_lock()
            try:
                res = self._gphoto(["--auto-detect"], timeout=5)
                lines = [l for l in res.stdout.split("\n") if "usb:" in l]
                canon = [l for l in lines if "Canon" in l]
                if canon or lines:
                    line = (canon or lines)[0]
                    self.camera_model = line.split("  ")[0].strip() or "Canon DSLR"
                    self.is_connected = True
                    status = {"connected": True, "model": self.camera_model, "driver": "gphoto2"}
                    self._cache(status)
                    return status
            except subprocess.TimeoutExpired:
                print("[Camera] gphoto2 timeout - USB bus may be busy or camera not responding")
            except Exception as e:
                print(f"[Camera] Detection error: {e}")

        self.is_connected = False
        usb_name = self._canon_on_usb_bus()
        if usb_name:
            hint = ("Canon camera is plugged in but gphoto2 is not installed. "
                    "Install it (macOS: 'brew install gphoto2', Linux: 'sudo apt install gphoto2') "
                    "and restart the daemon.") if not self.use_gphoto else (
                    "Canon camera is on USB but gphoto2 cannot open it. Turn the camera on, "
                    "set it to photo (not video/PC-connect) mode and close EOS Utility / Image Capture.")
            status = {"connected": False, "usb_detected": True, "model": usb_name,
                      "driver": "gphoto2" if self.use_gphoto else "none", "error": hint}
        else:
            status = {"connected": False, "usb_detected": False, "model": None,
                      "driver": "gphoto2" if self.use_gphoto else "none",
                      "error": "No Canon camera detected on USB. The kiosk will use the webcam."}
        self._cache(status)
        return status

    def _cache(self, status: Dict[str, Any]):
        self._last_status = status
        self._last_detect = time.time()

    def update_settings(self, profile: str, settings: Dict[str, str]) -> Dict[str, Any]:
        """Update Liveview or Flash Capture camera settings"""
        target = self.liveview_config if profile == "liveview" else self.flash_capture_config
        for key in ["iso", "shutter_speed", "white_balance", "aperture"]:
            if key in settings:
                target[key] = settings[key]

        print(f"[Camera] Updated {profile} profile: {target}")
        return {"status": "success", "profile": profile, "settings": target}

    def set_camera_hardware_config(self, iso: str, shutter: str, wb: str):
        """Send PTP/EDSDK command to camera hardware"""
        if self.use_gphoto and self.is_connected:
            try:
                self._gphoto(["--set-config", f"iso={iso}",
                              "--set-config", f"shutterspeed={shutter}",
                              "--set-config", f"whitebalance={wb}"], timeout=5)
            except Exception as e:
                print(f"[Camera] Hardware config error: {e}")

    def prepare_for_liveview(self):
        """Switch camera parameters to high-sensitivity liveview mode"""
        cfg = self.liveview_config
        self.set_camera_hardware_config(cfg["iso"], cfg["shutter_speed"], cfg["white_balance"])

    def get_preview_frame(self) -> Optional[bytes]:
        """Capture single live preview frame from camera sensor"""
        if self.use_gphoto and self.is_connected:
            try:
                res = self._gphoto(["--capture-preview", "--stdout"], timeout=4, text=False)
                if res.returncode == 0 and len(res.stdout) > 100:
                    return res.stdout
            except Exception:
                pass
        return None

    def trigger_flash_capture(self, save_path: Optional[str] = None) -> Dict[str, Any]:
        """
        1. Switch camera to Flash Capture parameters (Low ISO, 1/125s Flash Sync)
        2. Fire physical camera shutter & strobe trigger
        3. Switch back to Liveview parameters
        """
        flash_cfg = self.flash_capture_config
        print(f"[Camera] Switching to Flash profile: ISO {flash_cfg['iso']}, {flash_cfg['shutter_speed']}")
        self.set_camera_hardware_config(flash_cfg["iso"], flash_cfg["shutter_speed"], flash_cfg["white_balance"])

        output_file = save_path or f"/tmp/capture_{int(time.time()*1000)}.jpg"
        image_base64 = None

        if self.use_gphoto and self.is_connected:
            try:
                self._gphoto(["--capture-image-and-download", "--force-overwrite",
                              f"--filename={output_file}"], timeout=15)
            except Exception as e:
                print(f"[Camera] Hardware shutter trigger error: {e}")

        if os.path.exists(output_file):
            try:
                import base64
                with open(output_file, "rb") as f:
                    image_base64 = f"data:image/jpeg;base64,{base64.b64encode(f.read()).decode('utf-8')}"
            except Exception as e:
                print(f"[Camera] Failed to encode captured image: {e}")

        # Switch back to live preview mode immediately
        self.prepare_for_liveview()

        return {
            "status": "success",
            "file_path": output_file,
            "base64": image_base64,
            "flash_settings_applied": flash_cfg
        }

canon_camera = CanonCameraController()
