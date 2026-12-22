!macro customInit
  ; Force silent mode when launched by auto-updater (--updated) so no wizard screens appear
  ${if} ${isUpdated}
    SetSilent silent
  ${endif}
!macroend

!macro customCheckAppRunning
  ; Force-terminate the entire Katateeb process tree (including Chromium/WhatsApp child processes)
  ; before old-uninstaller or file replacement runs, preventing "cannot close katateeb" errors
  nsExec::Exec `"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXECUTABLE_FILENAME}"`
  Pop $0
  Sleep 800
  nsExec::Exec `"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXECUTABLE_FILENAME}"`
  Pop $0
  Sleep 700
!macroend
