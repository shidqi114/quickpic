"""
QuickPic Local Hardware Controller Service
Runs on the photobox's computer, on port 8000 unless QUICKPIC_PORT names another.
"""

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator
from typing import Dict, Any, Optional
import hmac
import json
import psutil
import re
import threading
import time
import os

# A desktop app can start us with a short PATH. The camera and printer code calls
# system tools by name (ioreg, killall, lpstat, lpr), and the gphoto2 command-line
# fallback may live in Homebrew, so make sure those folders are searched.
if os.name == "posix":
    _path = os.environ.get("PATH", "").split(os.pathsep)
    for _dir in ("/usr/bin", "/bin", "/usr/sbin", "/sbin", "/usr/local/bin", "/opt/homebrew/bin"):
        if _dir not in _path:
            _path.append(_dir)
    os.environ["PATH"] = os.pathsep.join(p for p in _path if p)

from camera_controller import canon_camera
from dnp_spooler import PrintError, dnp_spooler, load_image, make_test_strip
from exposure import make_router as exposure_router

app = FastAPI(title="QuickPic Local Hardware Controller", version="2.0.0")
app.include_router(exposure_router(canon_camera))


@app.on_event("shutdown")
def _release_camera():
    # Close the camera session cleanly: a session cut off mid-transfer can
    # leave the Canon unresponsive until it is switched off and on.
    canon_camera.stop_liveview()

# ----------------- WHO MAY CALL US -----------------
# Only this computer, from our own pages. The desktop app starts us with a token
# (QUICKPIC_DAEMON_TOKEN) and the list of its page origins (QUICKPIC_ALLOWED_ORIGINS);
# run by hand for development, both are optional.
_TOKEN = os.environ.get("QUICKPIC_DAEMON_TOKEN", "")
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]"}
_HOST = re.compile(r"(\[[0-9a-f:]+\]|[^:\[\]]*)(:\d{1,5})?")
_ORIGINS = {o.strip() for o in os.environ.get("QUICKPIC_ALLOWED_ORIGINS", "").split(",") if o.strip()}
_ORIGINS |= {"https://quickpic-olive.vercel.app"}
_LOCAL_ORIGIN = re.compile(r"^http://(localhost|127\.0\.0\.1)(:\d{1,5})?$")


def _origin_ok(origin: str) -> bool:
    return origin in _ORIGINS or bool(_LOCAL_ORIGIN.match(origin))


# A camera setting value, as the camera lists it: "1/125", 0"3, "White fluorescent (cool)".
# Empty means Auto. Printable text only, and never something that reads as a command-line flag.
_SAFE_VALUE = re.compile(r"[ -~]{0,64}")


def _safe_value(v: str) -> str:
    if not _SAFE_VALUE.fullmatch(v) or v.lstrip().startswith("-"):
        raise ValueError("unsupported value")
    return v


@app.middleware("http")
async def guard(request: Request, call_next):
    host = _HOST.fullmatch((request.headers.get("host") or "").lower())
    if not host or host[1] not in _LOCAL_HOSTS:
        return JSONResponse({"detail": "Forbidden"}, status_code=403)
    origin = request.headers.get("origin")
    if request.method != "OPTIONS":
        # Compared as bytes: a text comparison fails on letters outside ASCII.
        has_token = bool(_TOKEN) and hmac.compare_digest(request.headers.get("x-quickpic-token", "").encode(), _TOKEN.encode())
        if _TOKEN and not has_token:
            return JSONResponse({"detail": "Unauthorized"}, status_code=401)
        if not has_token:
            # No token (development): refuse web pages that are not ours.
            if origin and not _origin_ok(origin):
                return JSONResponse({"detail": "Forbidden"}, status_code=403)
            if not origin and request.headers.get("sec-fetch-site") == "cross-site":
                return JSONResponse({"detail": "Forbidden"}, status_code=403)
    # The exposure route lives in exposure.py, which stays as is: check its values here.
    if request.method == "POST" and request.url.path == "/camera/exposure":
        try:
            body = json.loads((await request.body()) or b"{}")
            for v in (body.values() if isinstance(body, dict) else [None]):
                if v is not None:
                    _safe_value(v if isinstance(v, str) else "\n")
        except Exception:
            return JSONResponse({"detail": "Unsupported value"}, status_code=422)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(_ORIGINS | {"http://localhost:3000", "http://127.0.0.1:3000"}),
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d{1,5})?$",
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-QuickPic-Token"],
)

class CameraSettingsRequest(BaseModel):
    profile: str  # "liveview" or "flash_capture"
    settings: Dict[str, str] = Field(max_length=20)

    @field_validator("profile")
    @classmethod
    def _profile(cls, v: str) -> str:
        if v not in ("liveview", "flash_capture"):
            raise ValueError("unknown profile")
        return v

    @field_validator("settings")
    @classmethod
    def _settings(cls, v: Dict[str, str]) -> Dict[str, str]:
        for key, val in v.items():
            if not re.match(r"^[a-z_]{1,32}$", key):
                raise ValueError("unsupported setting")
            _safe_value(val)
        return v

class PrintRequest(BaseModel):
    kiosk_id: str = Field(default="kiosk-1", pattern=r"^[A-Za-z0-9_-]{1,40}$")
    image_url_or_base64: str = Field(max_length=40_000_000)
    copies: int = Field(default=1, ge=1, le=50)
    layout: str = Field(default="strip-2x6", pattern=r"^[A-Za-z0-9_-]{1,32}$")
    # The printer's name as /printer/status lists it. Empty: a DNP or Citizen, if there is one.
    printer: str = Field(default="", max_length=220)

class TestPrintRequest(BaseModel):
    printer: str = Field(default="", max_length=220)

@app.get("/")
def index():
    return {
        "service": "QuickPic Hardware Controller",
        "status": "online",
        "timestamp": time.time()
    }

@app.get("/debug/usb")
def debug_usb_devices():
    """Diagnostic endpoint to list all USB devices and debug hardware detection"""
    import subprocess
    import shutil

    diagnostics = {
        "timestamp": time.time(),
        "tools_available": {
            "gphoto2": shutil.which("gphoto2") is not None,
            "lpstat": shutil.which("lpstat") is not None,
            "lpr": shutil.which("lpr") is not None,
            "lsusb": shutil.which("lsusb") is not None,
        },
        "camera_status": canon_camera.detect_camera(force=True),
        "printer_status": dnp_spooler.get_status(),
        "usb_devices": []
    }

    # List USB devices
    if shutil.which("lsusb"):
        try:
            res = subprocess.run(["lsusb"], capture_output=True, text=True, timeout=3)
            diagnostics["usb_devices"] = res.stdout.split("\n")
        except Exception as e:
            diagnostics["usb_devices_error"] = str(e)

    # List CUPS printers
    if shutil.which("lpstat"):
        try:
            res = subprocess.run(["lpstat", "-p", "-d"], capture_output=True, text=True, timeout=3)
            diagnostics["cups_printers"] = res.stdout
        except Exception as e:
            diagnostics["cups_error"] = str(e)

    return diagnostics

from fastapi.responses import StreamingResponse, Response

# ----------------- CAMERA ENDPOINTS -----------------

@app.get("/camera/status")
def get_camera_status():
    status = canon_camera.detect_camera()
    return {
        **status,
        "liveview_config": canon_camera.liveview_config,
        "flash_capture_config": canon_camera.flash_capture_config
    }

@app.get("/camera/stream")
@app.get("/camera/liveview")
def stream_camera():
    """Stream live preview from Canon camera as MJPEG stream"""
    if not canon_camera.detect_camera().get("connected"):
        # Fail fast so the browser <img> fires onError and the kiosk falls back to the webcam
        raise HTTPException(status_code=503, detail="No Canon camera connected")

    def frame_generator():
        # Push each new frame from the shared continuous live view as soon as it arrives
        seq = 0
        misses = 0
        while misses < 3:  # ~15 s without frames: camera unplugged / switched off
            seq, frame = canon_camera.wait_for_frame(seq, timeout=5)
            if frame:
                misses = 0
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n'
                       b'Content-Length: ' + str(len(frame)).encode() + b'\r\n\r\n' + frame + b'\r\n')
            else:
                misses += 1
    return StreamingResponse(frame_generator(), media_type="multipart/x-mixed-replace; boundary=frame")

@app.get("/camera/preview")
def get_preview_jpeg():
    """Single JPEG live preview frame"""
    frame = canon_camera.get_preview_frame()
    if frame:
        return Response(content=frame, media_type="image/jpeg")
    raise HTTPException(status_code=404, detail="Preview frame unavailable")

@app.post("/camera/settings")
def update_camera_settings(req: CameraSettingsRequest):
    return canon_camera.update_settings(req.profile, req.settings)

@app.post("/camera/capture")
def trigger_capture():
    return canon_camera.trigger_flash_capture()

@app.post("/camera/restart")
def restart_camera():
    """Troubleshoot: closes the camera session and looks for the camera again."""
    return canon_camera.restart()

# ----------------- PRINTER SPOOLER ENDPOINTS -----------------

@app.get("/printer/status")
def get_printer_status(printer: str = Query(default="", max_length=220)):
    return dnp_spooler.get_status(printer)

def _print_failed(e: PrintError):
    print(f"[Print] Failed ({e.reason}): {e}")
    return JSONResponse({"status": "failed", "reason": e.reason}, status_code=422 if e.reason == "image" else 503)

@app.post("/printer/print")
def print_picture(req: PrintRequest):
    try:
        return dnp_spooler.print_picture(load_image(req.image_url_or_base64), req.copies, req.printer)
    except PrintError as e:
        return _print_failed(e)

@app.post("/printer/test")
def print_test_sheet(req: TestPrintRequest):
    """One sheet of two test strips: shows the colours and where the paper is cut."""
    try:
        return dnp_spooler.print_picture(make_test_strip(), 1, req.printer)
    except PrintError as e:
        return _print_failed(e)

@app.post("/printer/resume")
def resume_printer(printer: str = Query(default="", max_length=220), clear: bool = False):
    """Troubleshoot: lets a stopped printer go on. `clear` drops the prints that wait in its queue first."""
    return dnp_spooler.resume(printer, clear)

def _stop_with_app(server, pid: int):
    """Ends us once the desktop app that started us is gone, also when it was killed.
    Left running, we would keep the port and refuse the next app, whose token is another one."""
    try:
        desktop_app = psutil.Process(pid)
        # A program that ended can stay listed as a zombie until whoever started it takes note.
        while desktop_app.is_running() and desktop_app.status() != psutil.STATUS_ZOMBIE:
            time.sleep(2)
    except psutil.NoSuchProcess:
        pass
    server.should_exit = True
    time.sleep(10)  # a camera call can hold things up
    os._exit(0)


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("QUICKPIC_PORT") or 8000)
    print(f"[QuickPic] Starting hardware companion service on port {port}...")
    # Only this computer may reach the camera and printer. No auto-reload: it restarts the camera session.
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, timeout_graceful_shutdown=5))
    app_pid = os.environ.get("QUICKPIC_APP_PID", "")
    if app_pid.isdigit():
        threading.Thread(target=_stop_with_app, args=(server, int(app_pid)), daemon=True).start()
    server.run()
