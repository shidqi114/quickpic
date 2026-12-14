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
        self._capturing = False
        self._last_status: Optional[Dict[str, Any]] = None
        self._last_detect = 0.0
        self._last_ptp_release = 0.0

        # Continuous live view: one long-running `gphoto2 --capture-movie --stdout`
        # process keeps the camera session open and streams MJPEG (~15-20 fps on an
        # EOS R100) instead of reconnecting for every single frame (~1 fps).
        self._live_proc: Optional[subprocess.Popen] = None
        self._live_lock = threading.Lock()
        self._frame_cond = threading.Condition()
        self._latest_frame: Optional[bytes] = None
        self._frame_seq = 0
        self._last_frame_time = 0.0
        self._last_client_time = 0.0
        # Settings last written to the camera, so a capture only sends changes
        self._applied_config: Dict[str, str] = {}

        # Camera Configuration Profiles
        self.liveview_config = {
            "iso": "1600",
            "shutter_speed": "1/60",
            "white_balance": "Auto",
            "aperture": "f/4.0"
        }

        # Settings for the real shot. The defaults suit a booth lit by continuous
        # light: auto ISO keeps the exposure short (ISO 100 without a strobe meant
        # 0.4 s, blurry shots) and the shutter speed is left to the mode dial (Av
        # and P reject it, which used to cost a failed USB call per shot). With a
        # studio strobe, set iso / shutter_speed / white_balance through
        # /camera/settings. drive_mode "Single" turns off the camera's self-timer:
        # with "Timer 2 sec" on, every shot fired 2 s late.
        self.flash_capture_config = {
            "iso": "Auto",
            "shutter_speed": "",
            "white_balance": "Auto",
            "aperture": "f/8.0",
            "drive_mode": "Single",
        }
        # Settings the camera refused (e.g. shutter speed in Av); not sent again
        # until the profile changes, so a refusal costs one retry, not one per shot.
        self._rejected_config: Dict[str, str] = {}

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
            # Any command other than auto-detect needs the camera to itself. Live
            # view is stopped while holding the USB lock, so a stream client can't
            # restart it before this command runs; it resumes once the lock is free.
            if args and args[0] != "--auto-detect":
                self.stop_liveview()
            return subprocess.run(["gphoto2", *args], capture_output=True, text=text, timeout=timeout)

    @staticmethod
    def _jpeg_complete(path: str) -> bool:
        try:
            if os.path.getsize(path) < 1024:
                return False
            with open(path, "rb") as f:
                f.seek(-2, os.SEEK_END)
                return f.read(2) == b"\xff\xd9"
        except OSError:
            return False

    def _gphoto_shot(self, args, output_file: str, timeout: float):
        """Run a capture command and return as soon as the photo is on disk.

        After saving the photo, gphoto2 still deletes it from the camera's RAM
        and closes the session, ~3 s on an EOS R100. That tail runs in the
        background, still holding the USB lock, so live view resumes after it.
        Returns (photo_saved, gphoto2 output).
        """
        self._usb_lock.acquire()
        handed_off = False
        self._capturing = True
        try:
            self.stop_liveview()
            proc = subprocess.Popen(["gphoto2", *args], stdout=subprocess.PIPE,
                                    stderr=subprocess.STDOUT, text=True)
            output = []
            saving = threading.Event()

            def read_output():
                for line in proc.stdout:
                    output.append(line)
                    if "Saving file as" in line:
                        saving.set()
            reader = threading.Thread(target=read_output, daemon=True)
            reader.start()

            deadline = time.time() + timeout
            while True:
                if saving.is_set() and self._jpeg_complete(output_file):
                    break
                if proc.poll() is not None:
                    reader.join(1)
                    break
                if time.time() > deadline:
                    proc.kill()
                    proc.wait()
                    raise subprocess.TimeoutExpired(proc.args, timeout)
                time.sleep(0.02)

            if proc.poll() is None:
                def finish():
                    try:
                        proc.wait(timeout=max(5.0, deadline - time.time()))
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait()
                    finally:
                        self._capturing = False
                        self._usb_lock.release()
                threading.Thread(target=finish, daemon=True).start()
                handed_off = True
                return True, "".join(output)
            return (proc.returncode == 0 and self._jpeg_complete(output_file)), "".join(output)
        finally:
            if not handed_off:
                self._capturing = False
                self._usb_lock.release()

    def detect_camera(self, force: bool = False) -> Dict[str, Any]:
        """Detect connected Canon camera via USB. Results are cached for a few
        seconds so frequent UI polling does not hammer the USB bus."""
        now = time.time()
        if self._capturing:
            # A shot is in progress and holds the USB bus; the camera is there.
            return {"connected": True, "model": self.camera_model, "driver": "gphoto2", "capturing": True}
        if self.liveview_active():
            # Frames are arriving right now, so the camera is clearly connected;
            # don't poke the USB bus while live view owns it.
            return {"connected": True, "model": self.camera_model, "driver": "gphoto2", "liveview": True}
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
        for key in ["iso", "shutter_speed", "white_balance", "aperture", "drive_mode"]:
            if key in settings:
                target[key] = settings[key]
        self._rejected_config.clear()

        print(f"[Camera] Updated {profile} profile: {target}")
        return {"status": "success", "profile": profile, "settings": target}

    def set_camera_hardware_config(self, iso: str, shutter: str, wb: str):
        """Send PTP/EDSDK command to camera hardware"""
        if self.use_gphoto and self.is_connected:
            try:
                res = self._gphoto(["--set-config", f"iso={iso}",
                                    "--set-config", f"shutterspeed={shutter}",
                                    "--set-config", f"whitebalance={wb}"], timeout=5)
                if res.returncode == 0:
                    self._applied_config.update(
                        {"iso": iso, "shutterspeed": shutter, "whitebalance": wb})
                else:
                    self._applied_config.clear()
            except Exception as e:
                print(f"[Camera] Hardware config error: {e}")

    def prepare_for_liveview(self):
        """Switch camera parameters to high-sensitivity liveview mode"""
        cfg = self.liveview_config
        self.set_camera_hardware_config(cfg["iso"], cfg["shutter_speed"], cfg["white_balance"])

    # ------------------------------------------------------------------
    # Continuous live view
    # ------------------------------------------------------------------
    def liveview_active(self) -> bool:
        return (self._live_proc is not None and self._live_proc.poll() is None
                and time.time() - self._last_frame_time < 3)

    def start_liveview(self) -> bool:
        """Start the long-running live view process if it isn't running."""
        if not self.use_gphoto:
            return False
        # Lock order is always USB lock, then live lock (same as _gphoto), so a
        # capture and a stream client restarting live view can't deadlock.
        with self._usb_lock, self._live_lock:
            if self._live_proc is not None and self._live_proc.poll() is None:
                return True
            self._release_ptp_lock()
            try:
                proc = subprocess.Popen(
                    ["gphoto2", "--capture-movie", "--stdout"],
                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=0)
            except Exception as e:
                print(f"[Camera] Could not start live view: {e}")
                return False
            self._live_proc = proc
            self._last_client_time = time.time()
            threading.Thread(target=self._read_liveview, args=(proc,), daemon=True).start()
            print("[Camera] Live view started")
            return True

    def stop_liveview(self):
        with self._live_lock:
            proc = self._live_proc
            self._live_proc = None
        if proc is None:
            return
        if proc.poll() is None:
            proc.terminate()  # gphoto2 ends the movie capture cleanly on SIGTERM
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=2)
        self._last_frame_time = 0.0
        print("[Camera] Live view stopped")

    def _read_liveview(self, proc: subprocess.Popen):
        """Split gphoto2's MJPEG output into JPEG frames and publish the latest one."""
        buf = bytearray()
        stdout = proc.stdout
        while stdout is not None:
            chunk = stdout.read(256 * 1024)
            if not chunk:
                break  # process exited (stopped, or camera unplugged / switched off)
            buf += chunk
            while True:
                start = buf.find(b"\xff\xd8")
                if start < 0:
                    buf.clear()
                    break
                end = buf.find(b"\xff\xd9", start + 2)
                if end < 0:
                    if start > 0:
                        del buf[:start]
                    break
                frame = bytes(buf[start:end + 2])
                del buf[:end + 2]
                with self._frame_cond:
                    self._latest_frame = frame
                    self._frame_seq += 1
                    self._last_frame_time = time.time()
                    self._frame_cond.notify_all()
            # Release the camera when nobody has watched for a while (saves battery,
            # lets the sensor cool and frees USB for status checks).
            if time.time() - self._last_client_time > 15:
                print("[Camera] Live view idle, releasing camera")
                threading.Thread(target=self.stop_liveview, daemon=True).start()
                break
        if self._live_proc is proc:
            with self._live_lock:
                if self._live_proc is proc:
                    self._live_proc = None
        with self._frame_cond:
            self._frame_cond.notify_all()

    def wait_for_frame(self, after_seq: int, timeout: float = 5.0):
        """Block until a frame newer than after_seq arrives. Returns (seq, frame) or (after_seq, None)."""
        self._last_client_time = time.time()
        if not (self._live_proc is not None and self._live_proc.poll() is None):
            if not self.start_liveview():
                return after_seq, None
        deadline = time.time() + timeout
        with self._frame_cond:
            while self._frame_seq <= after_seq:
                remaining = deadline - time.time()
                if remaining <= 0 or self._live_proc is None:
                    return after_seq, None
                self._frame_cond.wait(remaining)
            return self._frame_seq, self._latest_frame

    def get_preview_frame(self) -> Optional[bytes]:
        """Latest live view frame (starts live view on first use)."""
        if not self.use_gphoto:
            return None
        if self.liveview_active() and self._latest_frame:
            self._last_client_time = time.time()
            return self._latest_frame
        _, frame = self.wait_for_frame(self._frame_seq, timeout=6)
        if frame:
            return frame
        # Fallback: single preview grab (older bodies without movie-mode live view)
        try:
            res = self._gphoto(["--capture-preview", "--stdout"], timeout=4, text=False)
            if res.returncode == 0 and len(res.stdout) > 100:
                return res.stdout
        except Exception:
            pass
        return None

    def _config_changes(self, cfg: Dict[str, str]) -> Dict[str, str]:
        wanted = {
            "iso": cfg.get("iso"),
            "shutterspeed": cfg.get("shutter_speed"),
            "whitebalance": cfg.get("white_balance"),
            "drivemode": cfg.get("drive_mode"),
        }
        return {k: v for k, v in wanted.items()
                if v and self._applied_config.get(k) != v
                and self._rejected_config.get(k) != v}

    def trigger_flash_capture(self, save_path: Optional[str] = None) -> Dict[str, Any]:
        """
        Take a full-resolution photo with the camera's shutter and download it.

        Flash-profile settings are only sent when they differ from what the camera
        already has, and they go in the same gphoto2 call as the shot (one USB
        session instead of three). Settings are not switched back afterwards: live
        view runs in movie mode and exposes on its own, so the next shot doesn't
        have to pay for changing them again. On an EOS R100 the shutter fires
        about 1 s after the call starts and the photo is back ~2 s after it.
        """
        flash_cfg = self.flash_capture_config
        temp_file = save_path is None
        output_file = save_path or f"/tmp/quickpic_capture_{int(time.time()*1000)}.jpg"
        started = time.time()

        if not (self.use_gphoto and self.is_connected):
            return {"success": False, "status": "error",
                    "error": "No camera connected", "base64": None}

        changes = self._config_changes(flash_cfg)
        set_args = []
        for key, value in changes.items():
            set_args += ["--set-config", f"{key}={value}"]
        shot_args = ["--capture-image-and-download", "--force-overwrite",
                     f"--filename={output_file}"]

        error = None
        try:
            saved, out = self._gphoto_shot(set_args + shot_args, output_file, timeout=25)
            if saved:
                self._applied_config.update(changes)
            else:
                # A setting the current mode dial rejects (e.g. shutter speed in
                # Av) aborts the whole call; retry the shot without settings.
                if set_args:
                    print(f"[Camera] Settings rejected, shooting as-is: {out.strip()[-200:]}")
                    self._rejected_config.update(changes)
                    saved, out = self._gphoto_shot(shot_args, output_file, timeout=25)
                if not saved:
                    error = out.strip()[-300:] or "Capture failed"
        except subprocess.TimeoutExpired:
            error = "Camera did not respond in time"
        except Exception as e:
            error = str(e)

        image_base64 = None
        if os.path.exists(output_file):
            try:
                import base64
                with open(output_file, "rb") as f:
                    image_base64 = f"data:image/jpeg;base64,{base64.b64encode(f.read()).decode('utf-8')}"
            except Exception as e:
                error = f"Failed to read captured image: {e}"
            if temp_file:
                try:
                    os.remove(output_file)
                except OSError:
                    pass

        took = round(time.time() - started, 2)
        if image_base64:
            print(f"[Camera] Captured full-size photo in {took}s")
        else:
            print(f"[Camera] Capture failed after {took}s: {error}")

        return {
            "success": image_base64 is not None,
            "status": "success" if image_base64 else "error",
            "file_path": None if temp_file else output_file,
            "base64": image_base64,
            "error": None if image_base64 else (error or "No image returned"),
            "seconds": took,
            "flash_settings_applied": flash_cfg,
        }

canon_camera = CanonCameraController()
