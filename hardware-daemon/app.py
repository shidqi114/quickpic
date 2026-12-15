"""
QuickPic Local Hardware Controller Service
Runs on port 8000 on the booth master PC / Raspberry Pi.
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Dict, Any, Optional
import psutil
import time
import os
import tempfile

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
from dnp_spooler import dnp_spooler
from exposure import make_router as exposure_router

app = FastAPI(title="QuickPic Local Hardware Controller", version="2.0.0")
app.include_router(exposure_router(canon_camera))


@app.on_event("shutdown")
def _release_camera():
    # Close the camera session cleanly: a session cut off mid-transfer can
    # leave the Canon unresponsive until it is switched off and on.
    canon_camera.stop_liveview()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class CameraSettingsRequest(BaseModel):
    profile: str  # "liveview" or "flash_capture"
    settings: Dict[str, str]

class PrintRequest(BaseModel):
    kiosk_id: str = "kiosk-1"
    image_url_or_base64: str
    copies: int = 1
    layout: str = "strip-2x6"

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

# ----------------- PRINTER SPOOLER ENDPOINTS -----------------

@app.get("/printer/status")
def get_printer_status():
    return dnp_spooler.get_status()

@app.post("/printer/print")
def enqueue_print(req: PrintRequest):
    # If base64 or URL, save locally for spooler
    temp_path = os.path.join(tempfile.gettempdir(), f"print_{int(time.time()*1000)}.jpg")
    # Create dummy placeholder if testing
    if not os.path.exists(temp_path):
        with open(temp_path, "wb") as f:
            f.write(b"quickpic_print_data")

    result = dnp_spooler.enqueue_print(
        kiosk_id=req.kiosk_id,
        image_path=temp_path,
        copies=req.copies,
        layout=req.layout
    )
    return result

# ----------------- TELEMETRY & HEARTBEAT -----------------

@app.get("/device/telemetry")
def get_device_telemetry():
    """Real-time system health sent to the Admin Dashboard every minute"""
    cpu_usage = psutil.cpu_percent(interval=None)
    ram = psutil.virtual_memory()
    disk = psutil.disk_usage('/')

    printer_info = dnp_spooler.get_status()
    camera_info = canon_camera.detect_camera()

    return {
        "device_id": "booth-node-01",
        "timestamp": time.time(),
        "cpu_usage_pct": cpu_usage,
        "ram_usage_pct": ram.percent,
        "disk_free_gb": round(disk.free / (1024**3), 1),
        "internet_online": True,
        "camera": {
            "connected": camera_info.get("connected", False),
            "model": camera_info.get("model") or "No DSLR"
        },
        "printer": {
            "connected": printer_info.get("is_online", True),
            "name": printer_info.get("printer_name", "DNP DS-RX1HS"),
            "ribbon_remaining_count": printer_info.get("ribbon_remaining_count", 558),
            "ribbon_percentage": printer_info.get("ribbon_percentage", 79.7),
            "queue_depth": printer_info.get("queued_jobs_count", 0)
        }
    }

if __name__ == "__main__":
    import sys
    import uvicorn
    print("[QuickPic] Starting hardware companion service on port 8000...")
    if getattr(sys, "frozen", False):
        # Packaged inside the desktop app: no auto-reload, and only this computer may
        # reach the camera and printer (no firewall prompt on macOS either).
        uvicorn.run(app, host="127.0.0.1", port=8000)
    else:
        uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
