; OryvexVPN's additions to electron-builder's installer: an optional page that installs the Per-App
; driver (Windows Packet Filter, see src/main/perapp.ts) along with OryvexVPN, so Per-App works like
; Proxifier from the first connection, and its removal when OryvexVPN is uninstalled. Offline: the
; files come with OryvexVPN. Saved as UTF-8 with a BOM, which NSIS needs to read the Persian text.

!include nsDialogs.nsh

; The uninstaller is built from this file too, without these pages.
!ifndef BUILD_UNINSTALLER
  Var installDriver
  Var driverCheckbox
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
    !insertmacro MUI_HEADER_TEXT "Per-App driver  |  درایور برنامه‌محور" "Optional, recommended for Per-App mode  |  اختیاری، برای حالت برنامه‌محور پیشنهاد می‌شود"
    nsDialogs::Create 1018
    Pop $0
    ${NSD_CreateLabel} 0 0 100% 40u "With this driver, Per-App works like Proxifier: only the apps you choose are sent to the VPN, so connecting, disconnecting or switching servers never interrupts other apps, such as games. It comes with OryvexVPN, nothing is downloaded and no other app is installed; Windows asks for permission once."
    Pop $0
    ${NSD_CreateLabel} 0 42u 100% 40u "با این درایور، حالت برنامه‌محور مثل Proxifier کار می‌کند: فقط برنامه‌هایی که انتخاب می‌کنید به VPN فرستاده می‌شوند، پس وصل شدن، قطع شدن یا عوض کردن سرور برنامه‌های دیگر مثل بازی‌ها را قطع نمی‌کند. همراه OryvexVPN است، چیزی دانلود نمی‌شود و برنامه‌ی دیگری نصب نمی‌شود؛ ویندوز یک بار اجازه می‌خواهد."
    Pop $0
    ${NSD_CreateCheckbox} 0 86u 100% 12u "Install the Per-App driver  |  درایور برنامه‌محور نصب شود"
    Pop $driverCheckbox
    ${NSD_Check} $driverCheckbox
    ${NSD_CreateLabel} 0 102u 100% 36u "Installs Windows Packet Filter (NT KERNEL, free for non-commercial use, under its EULA, in OryvexVPN's resources\perapp folder); OryvexVPN's uninstaller removes it. You can also install it later from the Apps page.  |  بعداً هم از صفحه‌ی برنامه‌ها می‌شود نصبش کرد؛ با حذف OryvexVPN پاک می‌شود."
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
    ; OryvexVPN installs for this user without admin rights; the driver needs them, so this one step
    ; asks Windows. The script checks the file's hash and logs to %TEMP%\oryvex-install-driver.log.
    ; Sysnative: the 64-bit PowerShell, since this installer is 32-bit (the script also checks).
    ExecShellWait "runas" "$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\perapp\install-driver.ps1"' SW_HIDE
    DetailPrint "Per-App driver step finished"
  ${endif}
!macroend

!macro customUnInstall
  ; Updating runs the old uninstaller too; the driver stays then. Otherwise it goes with OryvexVPN, but
  ; only when OryvexVPN installed it (install-driver.ps1 notes that in the 64-bit registry).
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
