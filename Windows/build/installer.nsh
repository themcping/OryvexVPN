; OryvexVPN Modern Windows Setup Script (NSIS + electron-builder)
; Saved as UTF-8 with BOM so NSIS renders Persian strings cleanly.

!include nsDialogs.nsh

; Modernized branding & wizard presentation
!ifndef BUILD_UNINSTALLER
  !ifdef MUI_WELCOMEPAGE_TITLE
    !undef MUI_WELCOMEPAGE_TITLE
  !endif
  !define MUI_WELCOMEPAGE_TITLE "OryvexVPN  |  نصب OryvexVPN"
  !ifndef MUI_WELCOMEPAGE_TITLE_3LINES
    !define MUI_WELCOMEPAGE_TITLE_3LINES
  !endif
  !ifdef MUI_WELCOMEPAGE_TEXT
    !undef MUI_WELCOMEPAGE_TEXT
  !endif
  !define MUI_WELCOMEPAGE_TEXT "Fast, open-source anti-censorship VPN with multi-protocol routing, SNI Spoofer Direct, Smart Tor, and Per-App tunneling.$\r$\n$\r$\nنصب‌کننده مدرن OryvexVPN برای ویندوز با پشتیبانی از مسیریابی هوشمند، تونل مستقیم ضدسانسور و حالت برنامه‌محور.$\r$\n$\r$\n$_CLICK"
  !ifdef MUI_FINISHPAGE_TITLE
    !undef MUI_FINISHPAGE_TITLE
  !endif
  !define MUI_FINISHPAGE_TITLE "OryvexVPN is Ready  |  نصب کامل شد"
  !ifndef MUI_FINISHPAGE_TITLE_3LINES
    !define MUI_FINISHPAGE_TITLE_3LINES
  !endif
  !ifdef MUI_FINISHPAGE_TEXT
    !undef MUI_FINISHPAGE_TEXT
  !endif
  !define MUI_FINISHPAGE_TEXT "OryvexVPN has been installed on your computer. Click Finish to launch it now.$\r$\n$\r$\nOryvexVPN با موفقیت روی سیستم شما نصب شد. برای اجرا روی Finish کلیک کنید."
  !ifdef MUI_FINISHPAGE_LINK
    !undef MUI_FINISHPAGE_LINK
  !endif
  !define MUI_FINISHPAGE_LINK "Join @OryvexProjects on Telegram"
  !ifdef MUI_FINISHPAGE_LINK_LOCATION
    !undef MUI_FINISHPAGE_LINK_LOCATION
  !endif
  !define MUI_FINISHPAGE_LINK_LOCATION "https://t.me/OryvexProjects"
  !ifdef MUI_FINISHPAGE_LINK_COLOR
    !undef MUI_FINISHPAGE_LINK_COLOR
  !endif
  !define MUI_FINISHPAGE_LINK_COLOR "3B82F6"

  !ifdef MUI_FINISHPAGE_RUN
    !undef MUI_FINISHPAGE_RUN
  !endif
  !define MUI_FINISHPAGE_RUN
  !ifdef MUI_FINISHPAGE_RUN_TEXT
    !undef MUI_FINISHPAGE_RUN_TEXT
  !endif
  !define MUI_FINISHPAGE_RUN_TEXT "Launch OryvexVPN  |  اجرای OryvexVPN"
  !ifdef MUI_FINISHPAGE_RUN_FUNCTION
    !undef MUI_FINISHPAGE_RUN_FUNCTION
  !endif
  !define MUI_FINISHPAGE_RUN_FUNCTION "launchOryvexAfterInstall"

  Function launchOryvexAfterInstall
    SetOutPath "$INSTDIR"
    ClearErrors
    ${if} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ExecShell "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" SW_SHOWNORMAL
      ${if} ${Errors}
        ClearErrors
        ExecShell "runas" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" SW_SHOWNORMAL
      ${endif}
    ${else}
      ExecShell "" "$INSTDIR\OryvexVPN.exe" "" SW_SHOWNORMAL
      ${if} ${Errors}
        ClearErrors
        ExecShell "runas" "$INSTDIR\OryvexVPN.exe" "" SW_SHOWNORMAL
      ${endif}
    ${endif}
  FunctionEnd
!endif

; The uninstaller is built from this file too, without these pages.
!ifndef BUILD_UNINSTALLER
  Var installDriver
  Var driverCheckbox
  Var driverHeadingFont
!endif

!macro customInit
  ; Gracefully close running OryvexVPN and child core binaries before upgrading or uninstalling.
  nsExec::ExecToLog 'taskkill /F /IM OryvexVPN.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM oryvex-direct.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM oryvex-pt.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM oryvex-free.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM sing-box.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM xray.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM aether.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM tor.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM lyrebird.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM oryvex-lantern.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM psiphon-tunnel-core.exe /T'
!macroend

!macro customPageAfterChangeDir
  Page custom driverPageShow driverPageLeave

  Function driverPageShow
    ; Updates keep whatever the user chose before; an installed driver needs nothing.
    ${if} ${isUpdated}
      Abort
    ${endif}
    ; The file alone isn't enough: without its Windows service the driver does nothing.
    ClearErrors
    ReadRegDWORD $0 HKLM "SYSTEM\CurrentControlSet\Services\NDISRD" "Start"
    ${if} ${FileExists} "$WINDIR\Sysnative\drivers\ndisrd.sys"
    ${andIfNot} ${Errors}
      Abort
    ${endif}
    !insertmacro MUI_HEADER_TEXT "Per-App Engine  |  موتور برنامه‌محور" "Recommended for Per-App & Gaming Mode  |  پیشنهادی برای حالت برنامه‌محور و گیم"
    nsDialogs::Create 1018
    Pop $0

    CreateFont $driverHeadingFont "Segoe UI" 10 700

    ${NSD_CreateLabel} 0 2u 100% 14u "Per-App Tunnel Driver (Windows Packet Filter)"
    Pop $0
    SendMessage $0 ${WM_SETFONT} $driverHeadingFont 0

    ${NSD_CreateLabel} 0 18u 100% 34u "Route only selected apps through OryvexVPN without interrupting games, calls, or local apps when switching servers. Bundled offline — zero extra downloads."
    Pop $0

    ${NSD_CreateLabel} 0 54u 100% 34u "با نصب این درایور، فقط برنامه‌های انتخابی شما از VPN عبور می‌کنند و هنگام اتصال یا تغییر سرور، بازی‌ها و برنامه‌های دیگر قطع نمی‌شوند. کاملاً آفلاین و همراه برنامه است."
    Pop $0

    ${NSD_CreateHLine} 0 90u 100% 1u
    Pop $0

    ${NSD_CreateCheckbox} 0 96u 100% 14u "Install Per-App driver (recommended)  |  نصب درایور برنامه‌محور (پیشنهادی)"
    Pop $driverCheckbox
    SendMessage $driverCheckbox ${WM_SETFONT} $driverHeadingFont 0
    ${NSD_Check} $driverCheckbox

    ${NSD_CreateLabel} 0 113u 100% 28u "Installs Windows Packet Filter (NT KERNEL, free non-commercial) from resources\perapp and removes it cleanly when OryvexVPN is uninstalled.  |  با حذف OryvexVPN به‌صورت خودکار پاک می‌شود."
    Pop $0

    nsDialogs::Show
  FunctionEnd

  Function driverPageLeave
    ${NSD_GetState} $driverCheckbox $installDriver
  FunctionEnd
!macroend

!macro customInstall
  ${if} $installDriver == ${BST_CHECKED}
    DetailPrint "Installing the Per-App driver (Windows Packet Filter)..."
    ExecShellWait "runas" "$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\perapp\install-driver.ps1"' SW_HIDE
    DetailPrint "Per-App driver step finished"
  ${endif}
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    SetRegView 64
    ReadRegStr $0 HKLM "SOFTWARE\OryvexVPN\PerApp" "DriverProductCode"
    SetRegView lastused
    ${if} $0 != ""
    ${andIf} ${FileExists} "$INSTDIR\resources\perapp\install-driver.ps1"
      DetailPrint "Removing the Per-App driver..."
      ExecShellWait "runas" "$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\perapp\install-driver.ps1" -Uninstall' SW_HIDE
    ${endif}
  ${endif}
!macroend
