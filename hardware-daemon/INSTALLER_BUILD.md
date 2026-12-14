# Building GUI Installers for QuickPic Hardware Daemon

This guide explains how the QuickPic Photobooth app bundles the daemon on Windows
and macOS. The standalone NSIS daemon installer further down is the old,
gphoto2-based Windows route; the app no longer needs it.

## Windows: built into the QuickPic Photobooth app

`npm run electron:dist:win` first runs `hardware-daemon/build-daemon.ps1`, which:

1. freezes the daemon with PyInstaller into `hardware-daemon/dist-daemon/quickpic-daemon/`;
2. builds `canon-helper/` (C#, [FC.SDK](https://github.com/SharpAstro/FC.SDK)) into one
   self-contained `quickpic-canon.exe` and puts it next to `quickpic-daemon.exe`.

electron-builder copies that folder into the app (`resources/hardware-daemon-bin`),
and the app starts the daemon on launch. The daemon drives the Canon through
`quickpic-canon.exe`, which talks to the camera over Windows' own MTP/WPD driver.
The kiosk needs no Python, .NET, Canon EDSDK or gphoto2, and **no Zadig**: leave
the camera on Windows' default "MTP USB Device" driver. (A camera that was once
switched to WinUSB with Zadig must be switched back in Device Manager.)

Build on Windows with Python 3.10+ and the .NET 10 SDK (CI installs both). The
installer is unsigned, so Windows SmartScreen asks to confirm on first run.

## Windows: standalone daemon installer (legacy, gphoto2)

### Prerequisites
- [NSIS (Nullsoft Scriptable Install System)](https://nsis.sourceforge.io/) - Free, open-source
- Windows machine (for building the installer)

### Build Steps

1. **Install NSIS:**
   - Download from: https://nsis.sourceforge.io/Download
   - Run the installer and follow the wizard

2. **Build the installer:**
   ```cmd
   cd hardware-daemon
   "C:\Program Files (x86)\NSIS\makensis.exe" installer-windows.nsi
   ```

3. **Output:**
   - Creates: `QuickPic-Hardware-Daemon-Installer.exe`
   - Size: ~50-100 MB (includes Python packages)

4. **Distribution:**
   - Upload `.exe` to GitHub Releases
   - Users download and run the installer
   - Installer handles all dependencies and setup

### What the Windows Installer Does

✅ Checks for Python installation (guides user if missing)  
✅ Checks for gphoto2 installation (guides user if missing)  
✅ Installs Python dependencies via pip  
✅ Creates Start Menu shortcuts  
✅ Creates Desktop shortcut  
✅ Provides uninstall option  

### Customization

Edit `installer-windows.nsi` to:
- Change installation directory (line 16: `InstallDir`)
- Add/remove files to install (Section "Install")
- Customize shortcuts and branding
- Add additional registry entries or services

---

## macOS: built into the QuickPic Photobooth app

macOS no longer has a separate daemon installer. `npm run electron:dist:mac`
first runs `hardware-daemon/build-daemon.sh`, which freezes the daemon with
PyInstaller into `hardware-daemon/dist-daemon/quickpic-daemon/` (Python,
python-gphoto2, libgphoto2 and its camera drivers included). electron-builder
copies that folder into the app (`Contents/Resources/hardware-daemon-bin`), and
the app starts it on launch and stops it on quit. The kiosk needs no Python,
Homebrew or gphoto2.

Build on a Mac with Python 3.10+ (not the Xcode `/usr/bin/python3`; set
`PYTHON=/path/to/python3` to choose one). The output runs on the build Mac's
architecture (Apple Silicon → arm64).

---

## Automated CI/CD Build (GitHub Actions)

To automate installer building on every release, add this to `.github/workflows/build-installers.yml`:

```yaml
name: Build Hardware Daemon Installers

on:
  workflow_dispatch:
  push:
    tags:
      - "daemon-v*"

jobs:
  build-windows-installer:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install NSIS
        run: choco install nsis -y
      - name: Build Windows Installer
        run: |
          cd hardware-daemon
          "C:\Program Files (x86)\NSIS\makensis.exe" installer-windows.nsi
      - name: Upload to Release
        uses: softprops/action-gh-release@v2
        with:
          files: hardware-daemon/*.exe
```

Then tag releases with `daemon-v2.0.0` to automatically build installers.

---

## Distribution Workflow

1. **Build Installers** (locally or via CI/CD):
   ```bash
   # Windows: Open Git Bash and run
   cd hardware-daemon
   makensis installer-windows.nsi

   ```

2. **Create GitHub Release:**
   - Create a new release on GitHub
   - Tag: `daemon-v2.0.0` (or similar)
   - Upload `.exe` and `.dmg` files
   - Write release notes

3. **Share with Users:**
   - Send link to GitHub Releases page
   - Users download appropriate installer for their OS
   - Users run installer and follow prompts

4. **First Launch:**
   - User double-clicks installer
   - Installer checks/installs dependencies
   - User launches app from Start Menu (Windows) or Applications (macOS)
   - Daemon runs at `http://localhost:8000`

---

## Troubleshooting

### Windows (.exe) issues:
- **"Python not found"**: Guide user to python.org
- **"gphoto2 not found"**: Guide user to sourceforge
- **Installation fails**: Check NSIS log in install directory

### macOS app issues:
- **Camera not found in the packaged app**: check that `Contents/Resources/hardware-daemon-bin/quickpic-daemon` exists, and that EOS Utility / Image Capture are closed
- **build-daemon.sh fails**: install Python 3.10+ and rerun, or set `PYTHON=`

---

## File Sizes

Typical installer sizes:
- **Windows .exe**: 80-150 MB (includes Python runtime option)
- **macOS app .dmg**: ~260 MB (app + bundled daemon, ~45 MB of it the daemon)

To reduce size:
- Use lightweight Python (Miniconda instead of full Python)
- Compress DMG with `hdiutil compress`
- Exclude unnecessary Python packages from requirements.txt
