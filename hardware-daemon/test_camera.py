"""
Tests of the camera's recovery: python3 -m unittest test_camera

They use the virtual USB camera that comes with python-gphoto2, and skip without that package.
"""

import importlib.util
import os
import tempfile
import unittest

HAS_LIBRARY = importlib.util.find_spec("gphoto2") is not None
if HAS_LIBRARY:
    # Read when the library is loaded, so it is set before camera_controller is.
    os.environ["VCAMERADIR"] = tempfile.mkdtemp()

import camera_controller as c


@unittest.skipUnless(HAS_LIBRARY, "python-gphoto2 is not installed")
class Recovery(unittest.TestCase):
    def setUp(self):
        self.camera = c.CanonCameraController()
        self.addCleanup(self.camera.stop_liveview)
        self.opened, self.resets = c._open_session, c._reset_usb
        self.addCleanup(lambda: (setattr(c, "_open_session", self.opened), setattr(c, "_reset_usb", self.resets)))
        pause = c.time.sleep
        c.time.sleep = lambda s: pause(min(s, 0.05))
        self.addCleanup(lambda: setattr(c.time, "sleep", pause))

    def test_the_library_restarts_the_usb_connection(self):
        done = []
        real = c.gp.gp_port_reset
        c.gp.gp_port_reset = lambda port: done.append(real(port)) or done[-1]
        self.addCleanup(lambda: setattr(c.gp, "gp_port_reset", real))
        c._reset_usb()
        self.assertEqual(done, [c.gp.GP_OK])

    def test_a_camera_that_does_not_open_is_reset_and_tried_again(self):
        tries = []

        def stuck_once(workdir):
            tries.append("open")
            if len(tries) == 1:
                raise RuntimeError("the camera isn't answering")
            return self.opened(workdir)

        c._open_session = stuck_once
        c._reset_usb = lambda: tries.append("reset")
        self.assertTrue(self.camera.start_liveview())
        self.assertEqual(tries, ["open", "reset", "open"])

    def test_restart_finds_the_camera_again(self):
        self.assertTrue(self.camera.start_liveview())
        self.camera._rejected_config["iso"] = "100"
        self.assertEqual(self.camera.restart(), {"connected": True})
        self.assertFalse(self.camera._session_running())
        self.assertEqual(self.camera._rejected_config, {})


if __name__ == "__main__":
    unittest.main()
