"""
Canon DSLR / Mirrorless Camera Controller
Supports setting ISO, Shutter Speed, and White Balance with
separate profile configurations for Live Preview vs. Flash Capture.

Camera drivers:
- macOS / Linux: libgphoto2, through python-gphoto2 (or the gphoto2 command).
- Windows: quickpic-canon.exe (canon-helper/), built on FC.SDK, which uses
  Windows' own MTP/WPD camera driver: no Canon EDSDK, no Zadig.
"""

import subprocess
import shutil
import time
import os
import re
import select
import sys
import tempfile
import threading
import json
import queue
from typing import Dict, Any, Optional, Tuple

try:  # posix only: the gphoto2 shell runs on a pseudo-terminal
    import pty
except ImportError:
    pty = None

try:  # python-gphoto2: talks to libgphoto2 directly (pip install --user gphoto2)
    import gphoto2 as gp
except ImportError:
    gp = None

_PROMPT = b"} /> "  # end of the gphoto2 shell prompt: "gphoto2: {<cwd>} /> "


class _GphotoShell:
    """One `gphoto2 --shell` process on a pseudo-terminal: a single camera
    session that runs commands one after another without reconnecting. (On a
    pipe gphoto2 buffers its output, so the end of a command can't be seen.)"""

    def __init__(self, workdir: str):
        master, slave = pty.openpty()
        try:
            self.proc = subprocess.Popen(
                ["gphoto2", "--force-overwrite", "--shell"],
                stdin=slave, stdout=slave, stderr=slave, cwd=workdir, close_fds=True)
        finally:
            os.close(slave)
        self._fd = master
        self._buf = b""
        try:
            self._read_until_prompt(10)
        except Exception:
            self.close()
            raise

    def alive(self) -> bool:
        return self.proc.poll() is None

    def _read_until_prompt(self, timeout: float) -> str:
        deadline = time.time() + timeout
        while True:
            idx = self._buf.find(_PROMPT)
            if idx >= 0:
                out = self._buf[:idx]
                self._buf = self._buf[idx + len(_PROMPT):]
                return out.decode("utf-8", errors="replace")
            remaining = deadline - time.time()
            if remaining <= 0:
                raise TimeoutError("gphoto2 did not answer in time")
            ready, _, _ = select.select([self._fd], [], [], min(remaining, 0.5))
            if ready:
                try:
                    chunk = os.read(self._fd, 65536)
                except OSError:
                    chunk = b""
                if not chunk:
                    raise EOFError("gphoto2 exited")
                self._buf += chunk
            elif not self.alive():
                raise EOFError("gphoto2 exited")

    def run(self, command: str, timeout: float = 10) -> str:
        """Run one shell command and return its output (without the echoed command)."""
        os.write(self._fd, (command + "\n").encode())
        out = self._read_until_prompt(timeout)
        return out.split("\n", 1)[1] if "\n" in out else ""

    def close(self):
        if self.alive():
            try:
                os.write(self._fd, b"exit\n")
                self.proc.wait(timeout=3)
            except Exception:
                self.proc.kill()
                self.proc.wait(timeout=2)
        try:
            os.close(self._fd)
        except OSError:
            pass


class _LibSession:
    """Camera session through python-gphoto2: calls libgphoto2 directly, so
    there is no command-line process or text output to parse."""

    name = "gphoto2 library"

    def __init__(self):
        self._cam = gp.Camera()
        self._cam.init()

    def preview(self) -> Optional[bytes]:
        try:
            # Keep the CameraFile referenced until the bytes are copied: the
            # buffer belongs to it and is freed with it.
            camera_file = self._cam.capture_preview()
            data = bytes(memoryview(camera_file.get_data_and_size()))
        except gp.GPhoto2Error:
            return None  # e.g. busy while the shutter is firing
        return data if data[:2] == b"\xff\xd8" else None

    def set_config(self, key: str, value: str) -> bool:
        try:
            widget = self._cam.get_single_config(key)
            widget.set_value(value)
            self._cam.set_single_config(key, widget)
            return True
        except gp.GPhoto2Error:
            return False

    def trigger(self) -> Optional[str]:
        try:
            self._cam.trigger_capture()
            return None
        except gp.GPhoto2Error as e:
            return str(e)

    def download(self, wait_ms: int, dest: str) -> bool:
        """Handle camera events for up to wait_ms; save a new JPEG to dest."""
        while True:
            kind, data = self._cam.wait_for_event(wait_ms)
            if kind == gp.GP_EVENT_TIMEOUT:
                return False
            if kind != gp.GP_EVENT_FILE_ADDED:
                continue
            saved = False
            if data.name.lower().endswith((".jpg", ".jpeg")):
                self._cam.file_get(data.folder, data.name, gp.GP_FILE_TYPE_NORMAL).save(dest)
                saved = CanonCameraController._jpeg_complete(dest)
            try:
                # Free the camera's buffer; a RAW companion file is not used
                self._cam.file_delete(data.folder, data.name)
            except gp.GPhoto2Error:
                pass
            if saved:
                return True

    def close(self):
        try:
            self._cam.exit()
        except gp.GPhoto2Error:
            pass


class _ShellSession:
    """Camera session through one `gphoto2 --shell` process (fallback when
    python-gphoto2 is not installed or can't open the camera)."""

    name = "gphoto2 shell"

    def __init__(self, workdir: str):
        self._workdir = workdir
        self._preview_file = os.path.join(workdir, "capture_preview.jpg")
        self._shell = _GphotoShell(workdir)

    def preview(self) -> Optional[bytes]:
        out = self._shell.run("capture-preview", timeout=8)
        if "Saving file as" not in out:
            return None
        return CanonCameraController._read_jpeg(self._preview_file)

    def set_config(self, key: str, value: str) -> bool:
        out = self._shell.run(f"set-config {key}={value}", timeout=5)
        return "rror" not in out

    def trigger(self) -> Optional[str]:
        out = self._shell.run("trigger-capture", timeout=15)
        return (out.strip()[-300:] or "The shutter did not fire") if "*** Error" in out else None

    def download(self, wait_ms: int, dest: str) -> bool:
        out = self._shell.run(f"wait-event-and-download {wait_ms}ms", timeout=10)
        saved = False
        for name in re.findall(r"Saving file as (\S+)", out):
            path = os.path.join(self._workdir, name)
            if not saved and name.lower().endswith((".jpg", ".jpeg")) \
                    and CanonCameraController._jpeg_complete(path):
                shutil.move(path, dest)
                saved = True
                continue
            try:
                os.remove(path)  # a RAW companion file; only the JPEG is used
            except OSError:
                pass
        return saved

    def close(self):
        self._shell.close()


def _fcsdk_helper() -> Optional[str]:
    """Path of quickpic-canon.exe (Windows camera driver), if there is one.
    The packaged app ships it next to the frozen daemon; in development it is
    built into hardware-daemon/dist-canon-helper/. QUICKPIC_CANON_HELPER
    overrides both."""
    if sys.platform != "win32":
        return None
    here = os.path.dirname(os.path.abspath(__file__))
    candidates = [
        os.environ.get("QUICKPIC_CANON_HELPER", ""),
        os.path.join(os.path.dirname(sys.executable), "quickpic-canon.exe"),
        os.path.join(here, "dist-canon-helper", "quickpic-canon.exe"),
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return None


def _camera_driver() -> Optional[str]:
    """Which camera driver this machine has: "fcsdk" (Windows helper),
    "gphoto2" (python-gphoto2 library or gphoto2 command), or None."""
    if _fcsdk_helper():
        return "fcsdk"
    if gp is not None or shutil.which("gphoto2") is not None:
        return "gphoto2"
    return None


def _gphoto_available() -> bool:
    """True when the camera can be driven (see _camera_driver)."""
    return _camera_driver() is not None


class _FcSdkSession:
    """Camera session through quickpic-canon.exe (FC.SDK over Windows' WPD
    driver). One long-lived helper process holds the camera; each call is one
    JSON line to it and one JSON line back."""

    name = "FC.SDK (Windows WPD)"

    def __init__(self, helper: str):
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        self._proc = subprocess.Popen(
            [helper, "serve"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=None, creationflags=flags)
        self._lines: "queue.Queue[Optional[bytes]]" = queue.Queue()
        threading.Thread(target=self._read_lines, daemon=True).start()
        try:
            ready = self._receive(30)
        except Exception:
            self.close()
            raise
        if not ready.get("ok"):
            self.close()
            raise RuntimeError(ready.get("error") or "The camera helper could not open the camera")
        self.model = ready.get("model") or "Canon Camera"

    def _read_lines(self):
        for line in self._proc.stdout:
            self._lines.put(line)
        self._lines.put(None)  # the helper exited

    def _receive(self, timeout: float) -> Dict[str, Any]:
        try:
            line = self._lines.get(timeout=timeout)
        except queue.Empty:
            # A late answer would be read as the reply to the next command:
            # end the helper instead, and the session with it.
            self._proc.kill()
            raise RuntimeError("The camera helper stopped answering")
        if line is None:
            raise RuntimeError("The camera helper exited")
        return json.loads(line)

    def _call(self, command: Dict[str, Any], timeout: float) -> Dict[str, Any]:
        try:
            self._proc.stdin.write((json.dumps(command) + "\n").encode("utf-8"))
            self._proc.stdin.flush()
        except OSError:
            raise RuntimeError("The camera helper exited")
        return self._receive(timeout)

    def preview(self) -> Optional[bytes]:
        import base64
        reply = self._call({"cmd": "preview"}, timeout=8)
        if not reply.get("ok"):
            return None
        data = base64.b64decode(reply.get("jpeg") or "")
        return data if data[:2] == b"\xff\xd8" else None

    def set_config(self, key: str, value: str) -> bool:
        return bool(self._call({"cmd": "set", "key": key, "value": value}, timeout=8).get("ok"))

    def trigger(self) -> Optional[str]:
        reply = self._call({"cmd": "trigger"}, timeout=15)
        return None if reply.get("ok") else (reply.get("error") or "The shutter did not fire")

    def download(self, wait_ms: int, dest: str) -> bool:
        reply = self._call({"cmd": "download", "wait_ms": wait_ms, "dest": dest},
                           timeout=wait_ms / 1000 + 30)
        return bool(reply.get("saved")) and CanonCameraController._jpeg_complete(dest)

    def close(self):
        if self._proc.poll() is None:
            try:
                self._call({"cmd": "close"}, timeout=10)
            except Exception:
                pass
        try:
            self._proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self._proc.kill()


def _reset_usb() -> None:
    """Restarts the camera's USB connection, as pulling the cable would. The packaged
    app carries the gphoto2 library but not the command."""
    if gp is None:
        subprocess.run(["gphoto2", "--reset"], capture_output=True, timeout=20)
        return
    ports = gp.PortInfoList()
    ports.load()
    for _, path in gp.Camera.autodetect():
        if not path.startswith("usb:"):
            continue
        _, port = gp.gp_port_new()
        gp.gp_port_set_info(port, ports.get_info(ports.lookup_path(path)))
        if gp.gp_port_open(port) == gp.GP_OK:
            gp.gp_port_reset(port)
            gp.gp_port_close(port)


def _open_session(workdir: str):
    """Open a camera session. Windows: the FC.SDK helper. Elsewhere: the
    gphoto2 library when available, else the shell
    (QUICKPIC_CAMERA_BACKEND=shell forces the shell)."""
    helper = _fcsdk_helper()
    if helper:
        return _FcSdkSession(helper)
    if gp is not None and os.environ.get("QUICKPIC_CAMERA_BACKEND") != "shell":
        try:
            return _LibSession()
        except gp.GPhoto2Error as e:
            if e.code == gp.GP_ERROR_TIMEOUT:
                raise  # the camera itself isn't answering; the shell wouldn't either
            print(f"[Camera] gphoto2 library could not open the camera ({e}), using the shell")
        except Exception as e:
            print(f"[Camera] gphoto2 library could not open the camera ({e}), using the shell")
    return _ShellSession(workdir)


class _ShotJob:
    """A photo request handed to the camera session thread."""

    def __init__(self, output_file: str, changes: Dict[str, str]):
        self.output_file = output_file
        self.changes = changes
        self.triggered_at: Optional[float] = None
        self.error: Optional[str] = None
        self.done = threading.Event()

    def finish(self, error: Optional[str] = None):
        self.error = error
        self.done.set()


class CanonCameraController:
    def __init__(self):
        self.is_connected = False
        self.camera_model = "Canon DSLR"
        self.use_gphoto = _gphoto_available()
        self.driver = _camera_driver() or "none"
        self._usb_lock = threading.Lock()
        self._capturing = False
        self._last_status: Optional[Dict[str, Any]] = None
        self._last_detect = 0.0
        self._last_ptp_release = 0.0

        # Live view and photos share one camera session (python-gphoto2, or a
        # `gphoto2 --shell` process when the library is missing) driven by one thread. It pulls preview frames back to back
        # (~30 fps on an EOS R100) and, when a photo is asked for, fires the
        # shutter and fetches the file between frames, so the preview only
        # pauses while the camera is actually taking the picture.
        self._session_thread: Optional[threading.Thread] = None
        self._session_stop = threading.Event()
        self._session_alive = False
        self._accepting_shots = False
        self._shot_job: Optional[_ShotJob] = None
        self._shot_lock = threading.Lock()
        self._workdir = tempfile.mkdtemp(prefix="quickpic_camera_")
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
            elif sys.platform == "win32":
                # Canon USB vendor id 04A9, whatever driver Windows bound to it
                flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
                res = subprocess.run(
                    ["powershell", "-NoProfile", "-NonInteractive", "-Command",
                     "Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match 'VID_04A9' } "
                     "| Select-Object -First 1 -ExpandProperty FriendlyName"],
                    capture_output=True, text=True, timeout=8, creationflags=flags)
                name = res.stdout.strip()
                if name:
                    return name
            elif shutil.which("lsusb"):
                res = subprocess.run(["lsusb"], capture_output=True, text=True, timeout=3)
                for line in res.stdout.split("\n"):
                    if "04a9:" in line.lower() or "Canon" in line:
                        return line.split(" ", 6)[-1].strip() or "Canon Camera"
        except Exception:
            pass
        return None

    def _autodetect(self) -> list:
        """Names of the cameras gphoto2 can see on USB. Uses the library when
        it is there (the packaged app has no gphoto2 command), else the command.
        On Windows the FC.SDK helper lists the Canon cameras Windows can see."""
        helper = _fcsdk_helper()
        if helper:
            with self._usb_lock:
                flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
                res = subprocess.run([helper, "list"], capture_output=True, timeout=10,
                                     creationflags=flags)
            try:
                cameras = json.loads(res.stdout.decode("utf-8", "replace").strip() or "{}").get("cameras", [])
            except ValueError:
                return []
            return [c.get("name") or "Canon Camera" for c in cameras]
        if gp is not None:
            with self._usb_lock:
                return [name for name, port in gp.Camera.autodetect() if port.startswith("usb:")]
        res = self._gphoto(["--auto-detect"], timeout=5)
        return [l.split("  ")[0].strip() for l in res.stdout.split("\n") if "usb:" in l]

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
            return {"connected": True, "model": self.camera_model, "driver": self.driver, "capturing": True}
        if self.liveview_active() or self._shot_job is not None:
            # Frames are arriving right now, so the camera is clearly connected;
            # don't poke the USB bus while live view owns it.
            self.is_connected = True
            return {"connected": True, "model": self.camera_model, "driver": self.driver, "liveview": True}
        if not force and self._last_status and now - self._last_detect < 3:
            return self._last_status

        self.driver = _camera_driver() or "none"
        self.use_gphoto = self.driver != "none"
        status: Dict[str, Any]

        if self.use_gphoto:
            self._release_ptp_lock()
            try:
                cameras = self._autodetect()
                canon = [name for name in cameras if "Canon" in name]
                if canon or cameras:
                    self.camera_model = (canon or cameras)[0] or "Canon DSLR"
                    self.is_connected = True
                    status = {"connected": True, "model": self.camera_model, "driver": self.driver}
                    self._cache(status)
                    return status
            except subprocess.TimeoutExpired:
                print(f"[Camera] {self.driver} timeout - USB bus may be busy or camera not responding")
            except Exception as e:
                print(f"[Camera] Detection error: {e}")

        self.is_connected = False
        usb_name = self._canon_on_usb_bus()
        if usb_name:
            if sys.platform == "win32":
                hint = ("Canon camera is plugged in but the camera driver (quickpic-canon.exe) "
                        "is missing. Reinstall QuickPic.") if not self.use_gphoto else (
                        "Canon camera is on USB but Windows can't open it. Turn the camera on, "
                        "set it to photo mode, close EOS Utility, and if Zadig was ever used on "
                        "this camera, restore its driver to 'MTP USB Device' in Device Manager.")
            elif not self.use_gphoto:
                hint = ("Canon camera is plugged in but gphoto2 is not installed. "
                        "Install it (macOS: 'brew install gphoto2', Linux: 'sudo apt install gphoto2') "
                        "and restart the daemon.")
            else:
                hint = ("Canon camera is on USB but gphoto2 cannot open it. Turn the camera on, "
                        "set it to photo (not video/PC-connect) mode and close EOS Utility / Image Capture.")
            status = {"connected": False, "usb_detected": True, "model": usb_name,
                      "driver": self.driver, "error": hint}
        else:
            status = {"connected": False, "usb_detected": False, "model": None,
                      "driver": self.driver,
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
        if self.driver == "gphoto2" and self.is_connected:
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
        return self._session_alive and time.time() - self._last_frame_time < 3

    def _session_running(self) -> bool:
        t = self._session_thread
        return t is not None and t.is_alive()

    def start_liveview(self) -> bool:
        """Open the camera session (live view + photos) if it isn't open."""
        if not self.use_gphoto:
            return False
        # Lock order is always USB lock, then live lock (same as _gphoto), so a
        # one-off gphoto2 call and a stream client can't deadlock.
        with self._usb_lock, self._live_lock:
            if self._session_running():
                return True
            self._release_ptp_lock()
            try:
                session = _open_session(self._workdir)
            except Exception as e:
                # A session cut off mid-transfer (daemon killed, cable pulled)
                # can leave the camera answering nothing: a USB reset brings it
                # back without switching it off and on.
                if self.driver != "gphoto2":
                    print(f"[Camera] Could not open a camera session: {e}")
                    return False
                print(f"[Camera] Could not open a camera session ({e}), resetting USB")
                try:
                    _reset_usb()
                    time.sleep(2)
                    session = _open_session(self._workdir)
                except Exception as e2:
                    print(f"[Camera] Could not open a camera session: {e2}")
                    return False
            self._session_stop.clear()
            self._session_alive = True
            self._accepting_shots = True
            t = threading.Thread(target=self._session_loop, args=(session,), daemon=True)
            self._session_thread = t
            t.start()
            print(f"[Camera] Live view started ({session.name})")
            return True

    def stop_liveview(self):
        """Close the camera session and wait until it has let go of the camera."""
        with self._live_lock:
            t = self._session_thread
        if t is None:
            return
        self._session_stop.set()
        if t is not threading.current_thread():
            t.join(timeout=15)

    def restart(self) -> Dict[str, Any]:
        """Troubleshoot: closes the camera session, so the next look at the camera opens a fresh one."""
        self.stop_liveview()
        self._rejected_config.clear()
        return {"connected": bool(self.detect_camera(force=True).get("connected"))}

    @staticmethod
    def _read_jpeg(path: str) -> Optional[bytes]:
        try:
            with open(path, "rb") as f:
                data = f.read()
        except OSError:
            return None
        return data if data[:2] == b"\xff\xd8" else None

    def _session_loop(self, session):
        failures = 0
        try:
            while not self._session_stop.is_set():
                job = self._shot_job
                if job is not None and job.done.is_set():
                    job = None
                if job is not None and job.triggered_at is None:
                    self._fire_shutter(session, job)
                    continue

                watching = time.time() - self._last_client_time < 15
                if not watching and job is None:
                    # Nobody is looking: release the camera (saves battery, lets
                    # the sensor cool, frees USB). Stop taking shots first, then
                    # look once more so a request that just came in isn't lost.
                    self._accepting_shots = False
                    if self._shot_job is None:
                        print("[Camera] Live view idle, releasing camera")
                        break
                    self._accepting_shots = True
                    continue

                if watching:
                    frame = session.preview()
                    if frame:
                        failures = 0
                        with self._frame_cond:
                            self._latest_frame = frame
                            self._frame_seq += 1
                            self._last_frame_time = time.time()
                            self._frame_cond.notify_all()
                    elif job is None:
                        failures += 1
                        if failures >= 5:
                            print("[Camera] Live view failed: no preview frames from the camera")
                            break
                if job is not None:
                    self._collect_shot(session, job, 30 if watching else 200)
        except Exception as e:
            print(f"[Camera] Camera session ended: {e}")
        finally:
            self._accepting_shots = False
            self._session_alive = False
            job = self._shot_job
            # A request that hasn't fired yet stays queued for the next session.
            if job is not None and job.triggered_at is not None and not job.done.is_set():
                job.finish("The camera session closed while taking the photo")
            session.close()
            with self._live_lock:
                if self._session_thread is threading.current_thread():
                    self._session_thread = None
            self._last_frame_time = 0.0
            with self._frame_cond:
                self._frame_cond.notify_all()
            print("[Camera] Live view stopped")

    def _fire_shutter(self, session, job: _ShotJob):
        for key, value in job.changes.items():
            if session.set_config(key, value):
                self._applied_config[key] = value
            else:
                # e.g. shutter speed in Av mode: remember it, shoot as-is
                print(f"[Camera] Camera refused {key}={value}, shooting as-is")
                self._rejected_config[key] = value
        started = time.time()
        error = session.trigger()
        if error:
            job.finish(error)
            return
        job.triggered_at = time.time()
        print(f"[Camera] Shutter fired ({job.triggered_at - started:.2f}s)")

    def _collect_shot(self, session, job: _ShotJob, wait_ms: int):
        if session.download(wait_ms, job.output_file):
            job.finish()
        elif time.time() - (job.triggered_at or time.time()) > 12:
            job.finish("The camera did not send the photo")

    def wait_for_frame(self, after_seq: int, timeout: float = 5.0):
        """Block until a frame newer than after_seq arrives. Returns (seq, frame) or (after_seq, None)."""
        self._last_client_time = time.time()
        if not self._session_running():
            if not self.start_liveview():
                return after_seq, None
        deadline = time.time() + timeout
        with self._frame_cond:
            while self._frame_seq <= after_seq:
                remaining = deadline - time.time()
                if remaining <= 0 or not self._session_alive:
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
        if self.driver != "gphoto2":
            return None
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

    def _shot_in_session(self, output_file: str, changes: Dict[str, str]) -> Optional[str]:
        """Take the photo through the camera session. Returns an error message,
        None on success, or "no session" if no session could be opened."""
        job = _ShotJob(output_file, changes)
        self._shot_job = job
        deadline = time.time() + 25
        restarts = 0
        while not job.done.wait(0.1):
            if not (self._session_running() and self._accepting_shots):
                if job.triggered_at is not None:
                    return "The camera session closed while taking the photo"
                if restarts >= 2:
                    return "Could not open the camera"
                restarts += 1
                self.stop_liveview()  # let a session that is closing finish first
                if not self.start_liveview():
                    return "no session"
            if time.time() > deadline:
                return "Camera did not respond in time"
        return job.error

    def _shot_with_separate_call(self, output_file: str, changes: Dict[str, str]) -> Optional[str]:
        """Fallback: one gphoto2 call that sets the flash profile and shoots."""
        set_args = []
        for key, value in changes.items():
            set_args += ["--set-config", f"{key}={value}"]
        shot_args = ["--capture-image-and-download", "--force-overwrite",
                     f"--filename={output_file}"]
        try:
            saved, out = self._gphoto_shot(set_args + shot_args, output_file, timeout=25)
            if saved:
                self._applied_config.update(changes)
                return None
            # A setting the current mode dial rejects (e.g. shutter speed in
            # Av) aborts the whole call; retry the shot without settings.
            if set_args:
                print(f"[Camera] Settings rejected, shooting as-is: {out.strip()[-200:]}")
                self._rejected_config.update(changes)
                saved, out = self._gphoto_shot(shot_args, output_file, timeout=25)
            return None if saved else (out.strip()[-300:] or "Capture failed")
        except subprocess.TimeoutExpired:
            return "Camera did not respond in time"

    def trigger_flash_capture(self, save_path: Optional[str] = None) -> Dict[str, Any]:
        """
        Take a full-resolution photo with the camera's shutter and download it.

        The shot goes through the live view session: the shutter fires inside
        the session that is already streaming, and the file is fetched between
        preview frames. On an EOS R100 (python-gphoto2 session) the shutter
        fires ~0.6 s after the call, the preview pauses ~1 s while the camera
        writes the photo, and the photo is back ~1.8 s after the call. Flash-profile settings are only sent when
        they differ from what the camera already has. If no session can be
        opened, the photo is taken with a separate gphoto2 call instead.
        """
        flash_cfg = self.flash_capture_config
        temp_file = save_path is None
        output_file = save_path or os.path.join(
            tempfile.gettempdir(), f"quickpic_capture_{int(time.time()*1000)}.jpg")
        started = time.time()

        if not (self.use_gphoto and self.is_connected):
            return {"success": False, "status": "error",
                    "error": "No camera connected", "base64": None}

        changes = self._config_changes(flash_cfg)
        error = None
        if not self._shot_lock.acquire(timeout=30):
            error = "Another photo is still being taken"
        else:
            try:
                if os.path.exists(output_file):
                    os.remove(output_file)
                error = self._shot_in_session(output_file, changes)
                if error == "no session":
                    if self.driver == "gphoto2":
                        error = self._shot_with_separate_call(output_file, changes)
                    else:
                        error = "Could not open the camera"
            except Exception as e:
                error = str(e)
            finally:
                self._shot_job = None
                self._shot_lock.release()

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
