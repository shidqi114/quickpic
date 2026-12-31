"""
Prints strips and photos on the printer installed on this computer.

macOS and Linux go through CUPS (lp, lpstat, lpoptions), Windows through its own print
system (pywin32). Why not DNP's kit: docs/adr/0001-print-through-the-computers-printer.md

A DNP or Citizen photo printer is chosen automatically. Any other printer must be named,
so strips never land on an office printer by accident.
"""

import base64
import binascii
import io
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image, ImageDraw, ImageOps

# How long to watch a job before calling it printed. A 4x6 takes 8 to 15 s, but an
# unplugged or empty printer shows up within a few seconds.
WATCH_SECONDS = 6.0
# A print that stopped the printer before does so again within this time.
RESUME_SECONDS = 4.0
POLL_SECONDS = 0.5
MAX_SIDE = 12000
SHEET = (2400, 3600)  # 4x6 inches at 600 DPI

_PHOTO_PRINTER = re.compile(
    r"\bdnp\b|\bds[- ]?(rx1|40|80|620|820)|\bqw[- ]?410|\bc[xyz][- ]?0[12]\b|\bcw[- ]?0[12]\b|\bop[- ]?900",
    re.I,
)


class PrintError(Exception):
    """reason: missing, offline, paper, stopped, image or error."""

    def __init__(self, reason: str, detail: str = ""):
        super().__init__(detail or reason)
        self.reason = reason


# ----------------- PICTURE -----------------


def load_image(data: str) -> Image.Image:
    """A JPEG or PNG sent as a data URL or plain base64. Web addresses are never fetched."""
    if data.startswith("data:"):
        head, _, data = data.partition(",")
        if not re.fullmatch(r"data:image/(jpeg|jpg|png);base64", head):
            raise PrintError("image", "unsupported picture")
    try:
        raw = base64.b64decode(data, validate=True)
        img = Image.open(io.BytesIO(raw), formats=("JPEG", "PNG"))
        if not raw or max(img.size) > MAX_SIDE:
            raise PrintError("image", "picture too large")
        return img.convert("RGB")
    except PrintError:
        raise
    # A damaged PNG makes Pillow raise a SyntaxError.
    except (binascii.Error, ValueError, OSError, SyntaxError, Image.DecompressionBombError) as e:
        raise PrintError("image", str(e))


def is_strip(img: Image.Image) -> bool:
    """A 2x6 strip is three times as tall as wide; every other layout is wider than 1:2."""
    return img.width * 2 < img.height


def make_sheet(img: Image.Image) -> Image.Image:
    """The 4x6 sheet to print: two strips side by side, or the photo as it is."""
    if not is_strip(img):
        return img
    half = ImageOps.fit(img, (SHEET[0] // 2, SHEET[1]))
    sheet = Image.new("RGB", SHEET, "white")
    sheet.paste(half, (0, 0))
    sheet.paste(half, (SHEET[0] // 2, 0))
    return sheet


def sheets_for(copies: int, strip: bool) -> int:
    """Two strips come out of every sheet; an odd number leaves one spare."""
    return (copies + 1) // 2 if strip else copies


def make_test_strip() -> Image.Image:
    img = Image.new("RGB", (SHEET[0] // 2, SHEET[1]), "white")
    d = ImageDraw.Draw(img)
    d.rectangle((60, 60, img.width - 61, img.height - 61), outline="#1a4be0", width=12)
    for i in range(8):
        shade = round(255 * i / 7)
        d.rectangle((150, 300 + i * 300, img.width - 151, 599 + i * 300), fill=(shade, shade, shade))
    for i, color in enumerate(("#e02020", "#20a040", "#1a4be0")):
        d.rectangle((150 + i * 300, 2850, 449 + i * 300, 3150), fill=color)
    return img


# ----------------- PAPER SIZE -----------------


def choose_media(options: List[str], strip: bool) -> Optional[str]:
    """
    The driver's paper size for a sheet. Strips want the 4x6 that is cut into two 2x6;
    without one, a plain 4x6 (cut by hand). None leaves the driver's own setting.
    Doubled sizes such as "(4x6)x2" are two photos on a bigger ribbon, never ours.
    """
    if strip:
        for o in options:
            if re.search(r"(?<!\d)2x6|w288h432[-_]?div2", o, re.I):
                return o
    plain = [
        o
        for o in options
        if re.search(r"(?<!\d)(4x6|6x4)(?!\d)|w288h432", o, re.I)
        and not re.search(r"(?<!\d)2x6|div\d|\)\s*x\s*\d|4x6\s*x\s*\d|6x4\s*x\s*\d", o, re.I)
    ]
    borderless = [o for o in plain if re.search(r"bleed|borderless", o, re.I)]
    return (borderless or plain or [None])[0]


def is_photo_printer(*names: str) -> bool:
    return any(_PHOTO_PRINTER.search(n.replace("_", " ")) for n in names if n)


def has_photo_printer(usb_devices: List[str]) -> bool:
    """Whether one of these is a DNP or Citizen photo printer, by the maker's USB number (1452 and 1343)."""
    return any(re.match(r"USB\\VID_(1343|1452)&", d, re.I) for d in usb_devices)


# ----------------- MACOS AND LINUX -----------------


class CupsBackend:
    @staticmethod
    def _run(*cmd: str) -> "subprocess.CompletedProcess[str]":
        # English output whatever the computer's language: it is parsed below.
        env = {**os.environ, "LC_ALL": "C", "LANG": "C"}
        return subprocess.run(cmd, capture_output=True, text=True, timeout=10, env=env)

    def printers(self) -> List[Dict[str, str]]:
        try:
            out = self._run("lpstat", "-l", "-p").stdout
        except (OSError, subprocess.TimeoutExpired):
            return []
        found: List[Dict[str, str]] = []
        for line in out.splitlines():
            m = re.match(r"printer (\S+) (.*)", line)
            if m:
                state = "stopped" if m.group(2).startswith("disabled") else "ready"
                found.append({"name": m.group(1), "label": m.group(1).replace("_", " "), "state": state})
            elif found and line.strip().startswith("Description:"):
                found[-1]["label"] = line.split(":", 1)[1].strip() or found[-1]["label"]
            elif found and line.strip().startswith("Alerts:") and found[-1]["state"] == "ready":
                if re.search(r"\b(media-empty|media-needed)", line):
                    found[-1]["state"] = "paper"
                elif re.search(r"\boffline", line):
                    found[-1]["state"] = "offline"
        return found

    def _media(self, name: str) -> Tuple[str, List[str]]:
        try:
            out = self._run("lpoptions", "-p", name, "-l").stdout
        except (OSError, subprocess.TimeoutExpired):
            return "", []
        for line in out.splitlines():
            m = re.match(r"(PageSize|media)(?:/[^:]*)?:\s*(.*)", line)
            if m:
                return m.group(1), [o.lstrip("*") for o in m.group(2).split()]
        return "", []

    def send(self, name: str, sheet: Image.Image, sheets: int, strip: bool) -> str:
        key, options = self._media(name)
        media = choose_media(options, strip)
        # A private file nobody else on this computer can read or guess.
        fd, path = tempfile.mkstemp(prefix="quickpic_", suffix=".jpg")
        try:
            with os.fdopen(fd, "wb") as f:
                sheet.save(f, "JPEG", quality=95, dpi=(600, 600))
            cmd = ["lp", "-d", name, "-n", str(sheets), "-t", "QuickPic", "-o", "fit-to-page"]
            if media:
                cmd += ["-o", f"{key}={media}"]
            res = self._run(*cmd, path)
        except (OSError, subprocess.TimeoutExpired) as e:
            raise PrintError("error", str(e))
        finally:
            # lp has copied the file into the queue by the time it returns.
            os.unlink(path)
        m = re.search(r"request id is (\S+)", res.stdout)
        if res.returncode != 0 or not m:
            raise PrintError("error", res.stderr.strip())
        return m.group(1)

    def jobs(self, name: str) -> List[str]:
        out = self._run("lpstat", "-W", "not-completed", "-o", name).stdout
        return [line.split()[0] for line in out.splitlines() if line.strip()]

    def cancel(self, name: str, job: str) -> None:
        self._run("cancel", job)

    def resume(self, name: str) -> None:
        self._run("cupsenable", name)

    def lacks_driver(self) -> bool:
        return False  # Only Windows tells.


# ----------------- WINDOWS -----------------


class WindowsBackend:
    _OFFLINE = 0x80 | 0x1000  # PRINTER_STATUS_OFFLINE, NOT_AVAILABLE
    _PAPER = 0x8 | 0x10 | 0x40  # PAPER_JAM, PAPER_OUT, PAPER_PROBLEM
    _STOPPED = 0x1 | 0x2 | 0x100000 | 0x400000  # PAUSED, ERROR, USER_INTERVENTION, DOOR_OPEN
    _WORK_OFFLINE = 0x400  # PRINTER_ATTRIBUTE_WORK_OFFLINE

    def _state(self, info: Dict[str, Any]) -> str:
        status = info.get("Status", 0)
        if status & self._OFFLINE or info.get("Attributes", 0) & self._WORK_OFFLINE:
            return "offline"
        if status & self._PAPER:
            return "paper"
        return "stopped" if status & self._STOPPED else "ready"

    def printers(self) -> List[Dict[str, str]]:
        import win32print

        flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
        return [
            {"name": p["pPrinterName"], "label": p["pPrinterName"], "state": self._state(p)}
            for p in win32print.EnumPrinters(flags, None, 2)
        ]

    def _open_page(self, name: str, strip: bool) -> int:
        """A drawing surface for the printer, on the right paper size."""
        import win32con
        import win32gui
        import win32print

        handle = win32print.OpenPrinter(name)
        try:
            info = win32print.GetPrinter(handle, 2)
        finally:
            win32print.ClosePrinter(handle)
        mode = info["pDevMode"]
        port = info["pPortName"]
        names = [str(n).strip("\0 ") for n in win32print.DeviceCapabilities(name, port, win32con.DC_PAPERNAMES) or []]
        codes = win32print.DeviceCapabilities(name, port, win32con.DC_PAPERS) or []
        media = choose_media(names, strip)
        if mode is not None and media and len(codes) == len(names):
            mode.PaperSize = codes[names.index(media)]
            mode.Fields |= win32con.DM_PAPERSIZE
        return win32gui.CreateDC("WINSPOOL", name, mode)

    def send(self, name: str, sheet: Image.Image, sheets: int, strip: bool, output: Optional[str] = None) -> str:
        import win32con
        import win32gui
        import win32print
        from PIL import ImageWin

        try:
            hdc = self._open_page(name, strip)
        except Exception as e:
            raise PrintError("error", str(e))
        try:
            cap = lambda i: win32print.GetDeviceCaps(hdc, i)
            page_w, page_h = cap(win32con.PHYSICALWIDTH), cap(win32con.PHYSICALHEIGHT)
            left, top = cap(win32con.PHYSICALOFFSETX), cap(win32con.PHYSICALOFFSETY)
            if (page_w > page_h) != (sheet.width > sheet.height):
                sheet = sheet.rotate(90, expand=True)
            scale = min(page_w / sheet.width, page_h / sheet.height)
            w, h = max(1, round(sheet.width * scale)), max(1, round(sheet.height * scale))
            x, y = (page_w - w) // 2 - left, (page_h - h) // 2 - top
            dib = ImageWin.Dib(sheet.resize((w, h), Image.LANCZOS))
            job = win32print.StartDoc(hdc, ("QuickPic", output, None, 0))
            for _ in range(sheets):
                win32print.StartPage(hdc)
                dib.draw(ImageWin.HDC(hdc), (x, y, x + w, y + h))
                win32print.EndPage(hdc)
            win32print.EndDoc(hdc)
            return str(job)
        except Exception as e:
            raise PrintError("error", str(e))
        finally:
            win32gui.DeleteDC(hdc)

    def jobs(self, name: str) -> List[str]:
        import win32print

        handle = win32print.OpenPrinter(name)
        try:
            return [str(j["JobId"]) for j in win32print.EnumJobs(handle, 0, 999, 1)]
        finally:
            win32print.ClosePrinter(handle)

    def cancel(self, name: str, job: str) -> None:
        import win32print

        handle = win32print.OpenPrinter(name)
        try:
            win32print.SetJob(handle, int(job), 0, None, win32print.JOB_CONTROL_DELETE)
        finally:
            win32print.ClosePrinter(handle)

    def resume(self, name: str) -> None:
        """Ends a pause, and the "Use Printer Offline" that Windows leaves on after a loose cable."""
        import win32print

        access = win32print.PRINTER_ACCESS_ADMINISTER | win32print.PRINTER_ACCESS_USE
        handle = win32print.OpenPrinter(name, {"DesiredAccess": access})
        try:
            info = win32print.GetPrinter(handle, 2)
            if info["Attributes"] & self._WORK_OFFLINE:
                info["Attributes"] &= ~self._WORK_OFFLINE
                info["pSecurityDescriptor"] = None
                win32print.SetPrinter(handle, 2, info, 0)
            win32print.SetPrinter(handle, 0, None, win32print.PRINTER_CONTROL_RESUME)
        finally:
            win32print.ClosePrinter(handle)

    @staticmethod
    def usb_devices() -> List[str]:
        """What is on the USB cables now, with a driver or without, such as "USB\\VID_1343&PID_0005\\123"."""
        import ctypes

        cfgmgr = ctypes.WinDLL("cfgmgr32")
        present_usb = 0x1 | 0x100  # CM_GETIDLIST_FILTER_ENUMERATOR, CM_GETIDLIST_FILTER_PRESENT
        size = ctypes.c_ulong()
        if cfgmgr.CM_Get_Device_ID_List_SizeW(ctypes.byref(size), "USB", present_usb):
            return []
        names = ctypes.create_unicode_buffer(size.value)
        if cfgmgr.CM_Get_Device_ID_ListW("USB", names, size, present_usb):
            return []
        return [n for n in names[:].split("\0") if n]

    def lacks_driver(self) -> bool:
        return has_photo_printer(self.usb_devices())


# ----------------- WHAT THE DAEMON USES -----------------


class PrinterSpooler:
    def __init__(self, backend: Any = None):
        self.backend = backend or (WindowsBackend() if sys.platform == "win32" else CupsBackend())
        self.lock = threading.Lock()

    def _printers(self) -> List[Dict[str, str]]:
        try:
            return self.backend.printers()
        except Exception as e:
            print(f"[Print] Could not list printers: {e}")
            return []

    @staticmethod
    def _pick(printers: List[Dict[str, str]], wanted: str) -> Optional[Dict[str, str]]:
        if wanted:
            return next((p for p in printers if p["name"] == wanted), None)
        photo = [p for p in printers if is_photo_printer(p["name"], p["label"])]
        return next((p for p in photo if p["state"] == "ready"), photo[0] if photo else None)

    def _why_missing(self) -> str:
        """'driver': a photo printer is plugged in, but it can't be used until the maker's driver is installed."""
        try:
            return "driver" if self.backend.lacks_driver() else "missing"
        except Exception as e:
            print(f"[Print] Could not look for a printer without a driver: {e}")
            return "missing"

    def get_status(self, wanted: str = "") -> Dict[str, Any]:
        printers = self._printers()
        chosen = self._pick(printers, wanted)
        return {
            "name": chosen["name"] if chosen else None,
            "label": chosen["label"] if chosen else None,
            "state": chosen["state"] if chosen else self._why_missing(),
            "printers": printers,
        }

    def print_picture(self, img: Image.Image, copies: int = 1, wanted: str = "") -> Dict[str, Any]:
        """Prints and watches the job for a few seconds. Raises PrintError when nothing will come out."""
        strip = is_strip(img)
        sheets = sheets_for(copies, strip)
        sheet = make_sheet(img)
        with self.lock:
            chosen = self._pick(self._printers(), wanted)
            if not chosen:
                raise PrintError("missing")
            name = chosen["name"]
            job = self.backend.send(name, sheet, sheets, strip)
            self._watch(name, job)
        print(f"[Print] {job}: {sheets} sheet(s) on {name}")
        return {"status": "sent", "job_id": job, "printer": name, "sheets": sheets}

    def _state_of(self, name: str) -> str:
        return next((p["state"] for p in self._printers() if p["name"] == name), "missing")

    def resume(self, wanted: str = "", clear: bool = False) -> Dict[str, Any]:
        """
        Lets a stopped printer go on. Prints that wait in its queue come out then; `clear` drops
        them first, for a printer that one of them stops again and again, and names them. Never raises.
        """
        dropped: List[str] = []
        with self.lock:
            chosen = self._pick(self._printers(), wanted)
            if not chosen:
                return {"state": "missing", "dropped": dropped}
            name = chosen["name"]
            try:
                for job in self.backend.jobs(name) if clear else []:
                    self.backend.cancel(name, job)
                    dropped.append(job)
                self.backend.resume(name)
                end = time.monotonic() + RESUME_SECONDS
                while self._state_of(name) != "stopped" and self.backend.jobs(name) and time.monotonic() < end:
                    time.sleep(POLL_SECONDS)
            except Exception as e:
                print(f"[Print] Could not start {name} again: {e}")
            state = self._state_of(name)
        print(f"[Print] {name} is {state} after a new start, dropped: {dropped or 'nothing'}")
        return {"state": state, "dropped": dropped}

    def _watch(self, name: str, job: str) -> None:
        """
        The queue accepts jobs for a printer that is unplugged or out of paper. Such a job
        is taken back, or it would come out later in another guest's session.
        """
        end = time.monotonic() + WATCH_SECONDS
        state = "ready"
        try:
            while time.monotonic() < end:
                time.sleep(POLL_SECONDS)
                if job not in self.backend.jobs(name):
                    return
                state = next((p["state"] for p in self.backend.printers() if p["name"] == name), "missing")
                if state in ("stopped", "missing"):
                    break
        except Exception as e:
            print(f"[Print] Could not follow {job}: {e}")
            return
        if state != "ready":
            try:
                self.backend.cancel(name, job)
            except Exception as e:
                print(f"[Print] Could not cancel {job}: {e}")
            raise PrintError(state)


dnp_spooler = PrinterSpooler()
