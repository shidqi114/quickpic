# Camera and printer helper

A Python program that runs on the photobooth's own computer. It takes photos with a Canon camera and prints on a DNP or Citizen printer. The booth's page asks it at `http://localhost:8000`, and no other computer can reach it.

The desktop app has it built in, starts it, and starts it again if it stops. A photobooth needs nothing else installed. On Windows the camera goes through `quickpic-canon.exe` (`canon-helper/`), which uses Windows' own driver.

## Run it by hand

macOS:

```bash
cd hardware-daemon
pip3 install -r requirements.txt gphoto2
python3 app.py
```

Windows:

```powershell
cd hardware-daemon
pip install -r requirements.txt
dotnet publish canon-helper\QuickpicCanon.csproj -c Release -r win-x64 -o dist-canon-helper
python app.py
```

Without `QUICKPIC_DAEMON_TOKEN` it answers QuickPic's own pages. With it, only requests that carry the token in `X-QuickPic-Token`. The desktop app makes a new token at every start.

Build what the app ships with: `bash build-daemon.sh` on macOS, `powershell -ExecutionPolicy Bypass -File build-daemon.ps1` on Windows.

Test the printing and the camera: `python3 -m unittest test_printing test_camera`

## When something isn't found

`curl http://localhost:8000/debug/usb` lists the tools, the USB devices, the camera and the printer it sees.

- Camera: switch it on, use a USB cable that carries data, and close other programs that use the camera. On macOS, `gphoto2 --auto-detect` should name it.
- Printer: it has to be in the computer's own printer list. On macOS, `lpstat -p` shows that list.

## Addresses

| Address | Method | What it does |
|---|---|---|
| `/camera/status` | GET | Whether a camera is connected, and its settings |
| `/camera/exposure` | GET, POST | The exposure settings the camera offers, and changing them |
| `/camera/stream` | GET | Live view |
| `/camera/preview` | GET | One picture from the live view |
| `/camera/capture` | POST | Takes a photo |
| `/camera/restart` | POST | Closes the camera session and looks for the camera again |
| `/printer/status` | GET | The printer in use, its state, and every printer on this computer |
| `/printer/print` | POST | Prints a strip or photo |
| `/printer/test` | POST | Prints a test sheet |
| `/printer/resume` | POST | Lets a stopped printer go on. With `?clear=true` it drops the waiting prints first |
| `/debug/usb` | GET | What this computer sees |
