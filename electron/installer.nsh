; What the Windows installer does beyond electron-builder's own template. It asks nothing: it installs and starts the app.
; What goes wrong it fixes by itself, or it says in plain steps what to do. An update runs it silently: then it asks
; nothing at all.

; The installer speaks the computer's language when that is Indonesian, and English otherwise.
!macro say NAME ENGLISH INDONESIAN
  LangString ${NAME} ${LANG_ENGLISH} "${ENGLISH}"
  LangString ${NAME} ${LANG_INDONESIAN} "${INDONESIAN}"
!macroend

!macro customHeader
  ; The first four are the template's own, in words that say what to do.
  !pragma warning push
  !pragma warning disable 6030
  !insertmacro say installing "Installing QuickPic. It starts by itself…" "Memasang QuickPic. Nanti terbuka sendiri…"
  !insertmacro say x64WinRequired \
    "QuickPic doesn't work on this computer.$\n$\nUse a computer with 64-bit Windows 10 or 11." \
    "QuickPic tidak bisa dipakai di komputer ini.$\n$\nPakai komputer dengan Windows 10 atau 11 yang 64-bit."
  !insertmacro say appCannotBeClosed \
    "An older QuickPic is still open, and it can't be closed.$\n$\n1. Restart this computer.$\n2. Open this installer again." \
    "QuickPic versi lama masih terbuka dan tidak bisa ditutup.$\n$\n1. Restart komputer ini.$\n2. Buka lagi installer ini."
  !insertmacro say uninstallFailed \
    "The older QuickPic is in the way.$\n$\n1. Restart this computer.$\n2. Open this installer again." \
    "QuickPic versi lama menghalangi pemasangan.$\n$\n1. Restart komputer ini.$\n2. Buka lagi installer ini."
  !pragma warning pop

  !insertmacro say oldWindows \
    "This Windows is too old for QuickPic.$\n$\nUpdate it to Windows 10 or 11, or use another computer." \
    "Windows ini terlalu lama untuk QuickPic.$\n$\nPerbarui ke Windows 10 atau 11, atau pakai komputer lain."
  !insertmacro say noRoom \
    "This computer is too full: QuickPic needs $R7 MB on drive $R8.$\n$\n1. Empty the Recycle Bin.$\n2. Delete files or programs you don't need.$\n3. Then go on here." \
    "Komputer ini terlalu penuh: QuickPic perlu $R7 MB di drive $R8.$\n$\n1. Kosongkan Recycle Bin.$\n2. Hapus file atau program yang tidak dipakai.$\n3. Lalu lanjutkan di sini."
  !insertmacro say takenAway \
    "Something on this computer took a part of QuickPic away. Often that is an antivirus program.$\n$\n1. Open the antivirus program and allow QuickPic.$\n2. Open this installer again." \
    "Ada yang menghapus sebagian QuickPic dari komputer ini. Biasanya itu program antivirus.$\n$\n1. Buka program antivirus dan izinkan QuickPic.$\n2. Buka lagi installer ini."
!macroend

!ifndef BUILD_UNINSTALLER
  ; Waits until there is room on the drive of PATH: for the app, the package it comes in and the copy it is unpacked from.
  !macro needRoom PATH
    ${Do}
      ClearErrors
      ${GetRoot} "${PATH}" $R8
      ${DriveSpace} "$R8\" "/D=F /S=M" $R9
      ${If} ${Errors}
      ${OrIf} $R9 >= $R7
        ${ExitDo}
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(noRoom)" IDRETRY +2
      Quit
    ${Loop}
  !macroend

  !macro customInit
    ${IfNot} ${AtLeastWin10}
      MessageBox MB_OK|MB_ICONEXCLAMATION "$(oldWindows)" /SD IDOK
      Quit
    ${EndIf}
    ${IfNot} ${Silent}
      IntOp $R7 ${APP_64_UNPACKED_SIZE} / 341 ; three times its size, from KB to MB
      !insertmacro needRoom "$TEMP"
      !insertmacro needRoom "$INSTDIR"
    ${EndIf}
  !macroend
!endif

; Installing over an older version closes it. Whoever opened the installer wants that, so there is no question first.
!include "getProcessInfo.nsh"
Var pid
!macro customCheckAppRunning
  ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    !insertmacro IS_POWERSHELL_AVAILABLE
    ${GetProcessInfo} 0 $pid $1 $2 $3 $4
    ; An update waits a moment for the app that asked for it.
    ${If} ${isUpdated}
      Sleep 1300
    ${EndIf}
    ${For} $R1 1 5
      !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
      ${If} $R0 != 0
        ${ExitFor}
      ${EndIf}
      DetailPrint "$(appClosing)"
      ; Politely at first, then by force.
      ${If} $R1 == 1
        !insertmacro KILL_PROCESS "${APP_EXECUTABLE_FILENAME}" 0
      ${Else}
        !insertmacro KILL_PROCESS "${APP_EXECUTABLE_FILENAME}" 1
      ${EndIf}
      Sleep 1000
    ${Next}
  ${EndIf}
!macroend

!ifndef BUILD_UNINSTALLER
  !macro customInstall
    ${IfNot} ${FileExists} "$appExe"
      MessageBox MB_OK|MB_ICONEXCLAMATION "$(takenAway)" /SD IDOK
      SetErrorLevel 2
      Quit
    ${EndIf}

    ; Older installers could also install for everybody on this computer. That copy would stay next to this one, with a
    ; shortcut of the same name. Its settings belong to this one now, so they are kept. Windows asks for permission.
    ReadRegStr $R7 HKLM "${UNINSTALL_REGISTRY_KEY}" UninstallString
    ReadRegStr $R8 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $R7 != ""
    ${AndIf} $R8 != ""
      !insertmacro GetInQuotes $R7 "$R7"
      CopyFiles /SILENT "$R7" "$PLUGINSDIR\everybodys-uninstaller.exe"
      ExecShellWait "runas" "$PLUGINSDIR\everybodys-uninstaller.exe" "/S /KEEP_APP_DATA /allusers --updated _?=$R8"
    ${EndIf}
  !macroend
!endif
