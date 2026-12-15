#!/usr/bin/env bash
# Package the hardware daemon as a standalone program (macOS / Linux).
#
# The result, dist-daemon/quickpic-daemon/, carries its own Python, FastAPI, Pillow
# and python-gphoto2 with the libgphoto2 camera drivers, so the machine it runs on
# needs nothing installed. electron-builder copies it into the app (extraResources).
#
# Usage: bash hardware-daemon/build-daemon.sh   (PYTHON=/path/to/python3 to pick one)
set -euo pipefail

cd "$(dirname "$0")"

PYTHON="${PYTHON:-}"
if [ -z "$PYTHON" ]; then
  # Apple's /usr/bin/python3 lives inside Xcode and does not freeze cleanly; prefer a
  # standalone Python (Homebrew, python.org or actions/setup-python).
  for candidate in python3.12 python3.13 python3.11 python3.10 python3; do
    if command -v "$candidate" >/dev/null 2>&1 && [ "$(command -v "$candidate")" != "/usr/bin/python3" ]; then
      PYTHON="$(command -v "$candidate")"
      break
    fi
  done
fi
PYTHON="${PYTHON:-python3}"
echo "[build-daemon] Using $("$PYTHON" --version) at $PYTHON"

VENV=.build-venv
if [ ! -x "$VENV/bin/python" ]; then
  "$PYTHON" -m venv "$VENV"
fi
"$VENV/bin/python" -m pip install --quiet --upgrade pip
"$VENV/bin/python" -m pip install --quiet -r requirements.txt "gphoto2>=2.5" "pyinstaller>=6.0"

rm -rf build dist-daemon
"$VENV/bin/python" -m PyInstaller \
  --noconfirm \
  --clean \
  --onedir \
  --name quickpic-daemon \
  --distpath dist-daemon \
  --workpath build \
  --specpath build \
  --collect-all gphoto2 \
  --collect-submodules uvicorn \
  --hidden-import camera_controller \
  --hidden-import dnp_spooler \
  --hidden-import exposure \
  app.py

# PyInstaller skips libgphoto2's camera and USB drivers (camlibs/, iolibs/: plain .so
# files, not Python modules) and relinks the Python module to a second copy of
# libgphoto2. Put the wheel's own files back unchanged so the module and its drivers
# share one libgphoto2 in gphoto2/.dylibs, exactly as in a pip install.
GPHOTO_SRC="$("$VENV/bin/python" -c 'import gphoto2, os; print(os.path.dirname(gphoto2.__file__))')"
GPHOTO_DST=dist-daemon/quickpic-daemon/_internal/gphoto2
cp -R "$GPHOTO_SRC/libgphoto2/." "$GPHOTO_DST/libgphoto2/"
if [ -d "$GPHOTO_SRC/.dylibs" ]; then
  cp -R "$GPHOTO_SRC/.dylibs/." "$GPHOTO_DST/.dylibs/"
fi
cp "$GPHOTO_SRC"/_*.so "$GPHOTO_DST/"
for driver_dir in camlibs iolibs; do
  if ! ls "$GPHOTO_DST/libgphoto2/$driver_dir"/*.so >/dev/null 2>&1; then
    echo "[build-daemon] libgphoto2 $driver_dir missing from the build" >&2
    exit 1
  fi
done

echo "[build-daemon] Built $(pwd)/dist-daemon/quickpic-daemon/quickpic-daemon"
