# Package the hardware daemon as a standalone program (Windows).
#
# The result, dist-daemon\quickpic-daemon\, carries its own Python, FastAPI and
# Pillow plus quickpic-canon.exe, the Canon camera driver built on FC.SDK
# (canon-helper\). FC.SDK talks to the camera through Windows' own MTP/WPD
# driver, so the kiosk needs nothing installed: no Canon EDSDK, no gphoto2,
# no Zadig. electron-builder copies the folder into the app (extraResources).
#
# Needs: Python 3.10+ and the .NET 10 SDK on the build machine (CI installs both).
# Usage: powershell -ExecutionPolicy Bypass -File hardware-daemon\build-daemon.ps1
#        ($env:PYTHON = 'C:\path\to\python.exe' to pick a Python)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Invoke-Checked {
    param([string]$Exe, [string[]]$Arguments)
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Exe $($Arguments -join ' ') failed (exit $LASTEXITCODE)" }
}

$python = $env:PYTHON
if (-not $python) {
    $found = Get-Command python -ErrorAction SilentlyContinue
    if ($found) { $python = $found.Source } else { $python = 'py' }
}
Write-Host "[build-daemon] Using $(& $python --version) at $python"

$venv = '.build-venv'
$venvPython = Join-Path $venv 'Scripts\python.exe'
if (-not (Test-Path $venvPython)) {
    Invoke-Checked $python @('-m', 'venv', $venv)
}
Invoke-Checked $venvPython @('-m', 'pip', 'install', '--quiet', '--upgrade', 'pip')
Invoke-Checked $venvPython @('-m', 'pip', 'install', '--quiet', '-r', 'requirements.txt', 'pyinstaller>=6.0')

foreach ($dir in @('build', 'dist-daemon', 'dist-canon-helper')) {
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
}

Invoke-Checked $venvPython @(
    '-m', 'PyInstaller',
    '--noconfirm', '--clean', '--onedir',
    '--name', 'quickpic-daemon',
    '--distpath', 'dist-daemon',
    '--workpath', 'build',
    '--specpath', 'build',
    '--collect-submodules', 'uvicorn',
    '--hidden-import', 'camera_controller',
    '--hidden-import', 'dnp_spooler',
    '--hidden-import', 'exposure',
    'app.py'
)

# The Canon driver: one self-contained exe (its own .NET runtime inside).
Invoke-Checked 'dotnet' @(
    'publish', 'canon-helper\QuickpicCanon.csproj',
    '-c', 'Release', '-r', 'win-x64',
    '-o', 'dist-canon-helper'
)
$helper = 'dist-canon-helper\quickpic-canon.exe'
if (-not (Test-Path $helper)) { throw "[build-daemon] $helper was not built" }
Copy-Item $helper 'dist-daemon\quickpic-daemon\quickpic-canon.exe'

# Smoke test: the helper starts and answers "list" (no camera on CI: an empty list).
$listed = & 'dist-daemon\quickpic-daemon\quickpic-canon.exe' list
if ($LASTEXITCODE -ne 0 -or -not ($listed -match '"cameras"')) {
    throw "[build-daemon] quickpic-canon.exe list failed: $listed"
}
Write-Host "[build-daemon] quickpic-canon.exe list -> $listed"

# Smoke test: the packaged daemon starts and can see this computer's printers.
$daemon = Start-Process -FilePath (Join-Path $PSScriptRoot 'dist-daemon\quickpic-daemon\quickpic-daemon.exe') -PassThru -WindowStyle Hidden
try {
    $status = $null
    for ($i = 0; $i -lt 60 -and -not $status; $i++) {
        Start-Sleep -Milliseconds 500
        try { $status = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/printer/status' -TimeoutSec 5 } catch { }
    }
    if (-not $status) { throw '[build-daemon] quickpic-daemon.exe did not start' }
    # Windows on GitHub always has "Microsoft Print to PDF".
    if ($env:CI -and @($status.printers).Count -eq 0) { throw '[build-daemon] quickpic-daemon.exe cannot list printers' }
    Write-Host "[build-daemon] printers -> $(($status.printers | ForEach-Object { $_.name }) -join ', ')"
}
finally {
    Stop-Process -Id $daemon.Id -Force -ErrorAction SilentlyContinue
}

Write-Host "[build-daemon] Built $PSScriptRoot\dist-daemon\quickpic-daemon\quickpic-daemon.exe"
