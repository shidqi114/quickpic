"""
Printing tests. Run: python -m unittest test_printing   (from hardware-daemon/)

On macOS and Linux, stand-ins for lp, lpstat, lpoptions, cancel and cupsenable are put first on PATH,
so the real commands are built and parsed but nothing reaches a printer. On Windows, a
sheet is printed for real to "Microsoft Print to PDF", into a file.
"""

import base64
import io
import json
import os
import stat
import sys
import tempfile
import unittest

from PIL import Image

import dnp_spooler as d


def picture(w, h, color="#1a4be0", fmt="JPEG"):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), color).save(buf, fmt)
    return "data:image/%s;base64,%s" % (fmt.lower(), base64.b64encode(buf.getvalue()).decode())


class Pictures(unittest.TestCase):
    def test_reads_jpeg_and_png(self):
        self.assertEqual(d.load_image(picture(1200, 3600)).size, (1200, 3600))
        self.assertEqual(d.load_image(picture(24, 36, fmt="PNG")).size, (24, 36))

    def test_refuses_what_is_not_a_picture(self):
        for bad in ("", "test", "https://example.com/a.jpg", "file:///etc/passwd", "data:text/html;base64,PGI+",
                    "data:image/svg+xml;base64,PHN2Zy8+", "data:image/jpeg;base64,AAAA"):
            with self.assertRaises(d.PrintError) as e:
                d.load_image(bad)
            self.assertEqual(e.exception.reason, "image", bad)

    def test_two_strips_share_a_sheet(self):
        img = Image.new("RGB", (1200, 3600), "red")
        self.assertTrue(d.is_strip(img))
        sheet = d.make_sheet(img)
        self.assertEqual(sheet.size, (2400, 3600))
        self.assertEqual(sheet.getpixel((10, 10)), (255, 0, 0))
        self.assertEqual(sheet.getpixel((2390, 3590)), (255, 0, 0))

    def test_a_4x6_photo_stays_as_it_is(self):
        img = Image.new("RGB", (2400, 3600))
        self.assertFalse(d.is_strip(img))
        self.assertIs(d.make_sheet(img), img)

    def test_sheets(self):
        self.assertEqual([d.sheets_for(n, True) for n in (1, 2, 3, 4)], [1, 1, 2, 2])
        self.assertEqual([d.sheets_for(n, False) for n in (1, 2, 3)], [1, 2, 3])


class Paper(unittest.TestCase):
    def test_strips_take_the_cut_size(self):
        self.assertEqual(d.choose_media(["w288h432", "w288h432-div2", "w432h576"], True), "w288h432-div2")
        self.assertEqual(d.choose_media(["(4x6)", "(4x6)x2", "(2x6)x2"], True), "(2x6)x2")

    def test_photos_take_a_plain_4x6(self):
        self.assertEqual(d.choose_media(["(2x6)x2", "(4x6)x2", "(4x6)"], False), "(4x6)")
        self.assertEqual(d.choose_media(["w288h432-div2", "w288h432"], False), "w288h432")
        self.assertEqual(d.choose_media(["Letter", "4x6", "4x6.FullBleed", "A4"], False), "4x6.FullBleed")

    def test_strips_fall_back_to_a_plain_4x6(self):
        self.assertEqual(d.choose_media(["A4", "4x6"], True), "4x6")

    def test_other_sizes_are_left_to_the_driver(self):
        self.assertIsNone(d.choose_media(["Letter", "A4", "14x60"], False))

    def test_photo_printers(self):
        for name in ("DNP_DS_RX1", "DS-RX1HS", "DP-DS620", "Dai Nippon DNP DS820", "CITIZEN CY-02", "Citizen_CX_02", "DNP QW410"):
            self.assertTrue(d.is_photo_printer(name), name)
        for name in ("Canon_G2010_series", "HP LaserJet", "CITIZEN CT-S310II", "Microsoft Print to PDF"):
            self.assertFalse(d.is_photo_printer(name), name)

    def test_photo_printers_on_a_cable(self):
        for usb in ("USB\\VID_1343&PID_0005\\RX1HS8A1", "USB\\VID_1452&PID_9201\\6&2A", "usb\\vid_1452&pid_8b01\\1"):
            self.assertTrue(d.has_photo_printer(["USB\\ROOT_HUB30\\4&1", usb]), usb)
        self.assertFalse(d.has_photo_printer(["USB\\ROOT_HUB30\\4&1", "USB\\VID_04A9&PID_32E9\\1", "USB\\VID_13430&PID_1\\1"]))


class Undriven:
    """A computer with a photo printer on the cable that no driver knows."""

    def __init__(self, *printers):
        self.found = [{"name": n, "label": n, "state": "ready"} for n in printers]

    def printers(self):
        return self.found

    def lacks_driver(self):
        return True


class Drivers(unittest.TestCase):
    def test_a_printer_without_a_driver_is_told_apart(self):
        self.assertEqual(d.PrinterSpooler(Undriven("Microsoft Print to PDF")).get_status()["state"], "driver")
        self.assertEqual(d.PrinterSpooler(Undriven("DS-RX1")).get_status()["state"], "ready")

    def test_the_picked_printer_may_be_a_third_one(self):
        self.assertEqual(d.PrinterSpooler(Undriven("Office")).get_status("Office")["state"], "ready")


FAKE = """#!%s
import json, os, shutil, sys
box = os.environ["FAKE_CUPS"]
tool = os.path.basename(sys.argv[0])
args = sys.argv[1:]
with open(os.path.join(box, "state.json")) as f:
    state = json.load(f)
with open(os.path.join(box, "calls.txt"), "a") as f:
    f.write(json.dumps([tool] + args) + "\\n")
if tool == "lpstat" and "-p" in args:
    print(state["printers"])
elif tool == "lpstat" and state.get("pending"):
    print(state["pending"])
elif tool == "lpoptions":
    print(state["options"])
elif tool == "lp":
    shutil.copy(args[-1], os.path.join(box, "sheet.jpg"))
    print("request id is %%s-7 (1 file(s))" %% args[args.index("-d") + 1])
elif tool in state:
    # What the printers and the queue look like after this command.
    with open(os.path.join(box, "state.json"), "w") as f:
        json.dump({**state, **state[tool]}, f)
"""

DNP = "printer DNP_DS_RX1 is idle.  enabled since Wed\n\tDescription: DNP DS-RX1\n\tAlerts: %s"
OFFICE = "printer Office is idle.  enabled since Wed\n\tDescription: Canon G2010\n\tAlerts: none"


@unittest.skipIf(sys.platform == "win32", "CUPS")
class Cups(unittest.TestCase):
    def setUp(self):
        self.box = tempfile.mkdtemp()
        for tool in ("lp", "lpstat", "lpoptions", "cancel", "cupsenable"):
            path = os.path.join(self.box, tool)
            with open(path, "w") as f:
                f.write(FAKE % sys.executable)
            os.chmod(path, os.stat(path).st_mode | stat.S_IXUSR)
        self.old = dict(os.environ)
        os.environ["PATH"] = self.box + os.pathsep + os.environ["PATH"]
        os.environ["FAKE_CUPS"] = self.box
        d.WATCH_SECONDS, d.RESUME_SECONDS, d.POLL_SECONDS = 0.6, 0.6, 0.05
        self.spooler = d.PrinterSpooler(d.CupsBackend())
        self.strip = d.load_image(picture(1200, 3600))

    def tearDown(self):
        os.environ.clear()
        os.environ.update(self.old)

    def cups(self, printers, **more):
        state = {"printers": printers, "options": "PageSize/Media Size: *w288h432 w288h432-div2 w432h576", **more}
        with open(os.path.join(self.box, "state.json"), "w") as f:
            json.dump(state, f)

    def calls(self, tool):
        with open(os.path.join(self.box, "calls.txt")) as f:
            return [c[1:] for c in map(json.loads, f) if c[0] == tool]

    def test_prints_three_strips_on_two_cut_sheets(self):
        self.cups(OFFICE + "\n" + DNP % "none")
        res = self.spooler.print_picture(self.strip, 3)
        self.assertEqual((res["status"], res["printer"], res["sheets"]), ("sent", "DNP_DS_RX1", 2))
        (args,) = self.calls("lp")
        self.assertEqual(args[args.index("-d") + 1], "DNP_DS_RX1")
        self.assertEqual(args[args.index("-n") + 1], "2")
        self.assertIn("PageSize=w288h432-div2", args)
        self.assertFalse(os.path.exists(args[-1]), "the picture must not stay on disk")
        with Image.open(os.path.join(self.box, "sheet.jpg")) as sheet:
            self.assertEqual(sheet.size, (2400, 3600))

    def test_never_picks_an_office_printer(self):
        self.cups(OFFICE)
        with self.assertRaises(d.PrintError) as e:
            self.spooler.print_picture(self.strip)
        self.assertEqual(e.exception.reason, "missing")
        self.assertEqual(self.calls("lp"), [])
        self.assertEqual(self.spooler.get_status()["state"], "missing")
        self.assertEqual([p["name"] for p in self.spooler.get_status()["printers"]], ["Office"])

    def test_uses_an_office_printer_when_it_was_picked(self):
        self.cups(OFFICE, options="PageSize/Media Size: Letter *A4 4x6 4x6.FullBleed")
        self.assertEqual(self.spooler.print_picture(self.strip, 1, "Office")["printer"], "Office")
        self.assertIn("PageSize=4x6.FullBleed", self.calls("lp")[0])

    def test_an_unknown_name_is_refused(self):
        self.cups(DNP % "none")
        with self.assertRaises(d.PrintError):
            self.spooler.print_picture(self.strip, 1, "-o raw")
        self.assertEqual(self.calls("lp"), [])

    def test_takes_the_job_back_when_nothing_comes_out(self):
        for alert, reason in (("offline-report", "offline"), ("media-empty-error", "paper")):
            self.cups(DNP % alert, pending="DNP_DS_RX1-7  me  1024  Wed")
            with self.assertRaises(d.PrintError) as e:
                self.spooler.print_picture(self.strip)
            self.assertEqual(e.exception.reason, reason)
            self.assertEqual(self.calls("cancel")[-1], ["DNP_DS_RX1-7"])

    def test_a_slow_print_on_a_ready_printer_counts(self):
        self.cups(DNP % "none", pending="DNP_DS_RX1-7  me  1024  Wed")
        self.assertEqual(self.spooler.print_picture(self.strip)["status"], "sent")
        self.assertEqual(self.calls("cancel"), [])

    def test_an_old_alert_does_not_block_a_print_that_went_through(self):
        self.cups(DNP % "offline-report")
        self.assertEqual(self.spooler.print_picture(self.strip)["status"], "sent")

    def test_stopped_printer(self):
        self.cups("printer DNP_DS_RX1 disabled since Wed -\n\tDescription: DNP", pending="DNP_DS_RX1-7 me 1 Wed")
        self.assertEqual(self.spooler.get_status()["state"], "stopped")
        with self.assertRaises(d.PrintError) as e:
            self.spooler.print_picture(self.strip)
        self.assertEqual(e.exception.reason, "stopped")

    STOPPED = "printer DNP_DS_RX1 disabled since Wed -\n\tDescription: DNP"
    WAITING = "DNP_DS_RX1-7 me 1 Wed\nDNP_DS_RX1-8 me 1 Wed"

    def test_a_stopped_printer_goes_on_and_keeps_its_prints(self):
        self.cups(self.STOPPED, pending=self.WAITING, cupsenable={"printers": DNP % "none", "pending": ""})
        self.assertEqual(self.spooler.resume(), {"state": "ready", "dropped": []})
        self.assertEqual(self.calls("cupsenable"), [["DNP_DS_RX1"]])
        self.assertEqual(self.calls("cancel"), [])

    def test_a_printer_that_stops_again_is_reported(self):
        self.cups(self.STOPPED, pending=self.WAITING)
        self.assertEqual(self.spooler.resume(), {"state": "stopped", "dropped": []})

    def test_waiting_prints_are_dropped_only_when_asked(self):
        self.cups(self.STOPPED, pending=self.WAITING, cancel={"pending": ""}, cupsenable={"printers": DNP % "none"})
        self.assertEqual(self.spooler.resume(clear=True), {"state": "ready", "dropped": ["DNP_DS_RX1-7", "DNP_DS_RX1-8"]})
        self.assertEqual(self.calls("cancel"), [["DNP_DS_RX1-7"], ["DNP_DS_RX1-8"]])

    def test_an_office_printer_is_left_alone(self):
        self.cups(OFFICE, pending=self.WAITING)
        self.assertEqual(self.spooler.resume(clear=True), {"state": "missing", "dropped": []})
        self.assertEqual(self.calls("cupsenable") + self.calls("cancel"), [])


@unittest.skipUnless(sys.platform == "win32", "Windows")
class Windows(unittest.TestCase):
    PDF = "Microsoft Print to PDF"

    def test_lists_printers_and_prints_a_sheet(self):
        backend = d.WindowsBackend()
        printers = {p["name"]: p for p in backend.printers()}
        print("printers:", printers)
        self.assertIn(self.PDF, printers)
        self.assertEqual(printers[self.PDF]["state"], "ready")
        out = os.path.join(tempfile.mkdtemp(), "sheet.pdf")
        sheet = d.make_sheet(d.make_test_strip())
        job = backend.send(self.PDF, sheet, 2, True, output=out)
        self.assertTrue(job.isdigit())
        for _ in range(60):
            if job not in backend.jobs(self.PDF):
                break
            d.time.sleep(0.5)
        with open(out, "rb") as f:
            data = f.read()
        self.assertTrue(data.startswith(b"%PDF"))
        self.assertGreater(len(data), 5000)

    def test_an_office_printer_is_not_picked(self):
        self.assertEqual(d.PrinterSpooler().get_status()["state"], "missing")

    def test_lists_what_is_plugged_in(self):
        devices = d.WindowsBackend.usb_devices()
        print("usb:", devices)
        self.assertTrue(all(name.upper().startswith("USB\\") for name in devices), devices)

    def test_a_paused_printer_goes_on(self):
        import win32print

        handle = win32print.OpenPrinter(self.PDF, {"DesiredAccess": win32print.PRINTER_ACCESS_ADMINISTER | win32print.PRINTER_ACCESS_USE})
        try:
            win32print.SetPrinter(handle, 0, None, win32print.PRINTER_CONTROL_PAUSE)
        finally:
            win32print.ClosePrinter(handle)
        spooler = d.PrinterSpooler()
        self.assertEqual(spooler.get_status(self.PDF)["state"], "stopped")
        self.assertEqual(spooler.resume(self.PDF), {"state": "ready", "dropped": []})


if __name__ == "__main__":
    unittest.main()
