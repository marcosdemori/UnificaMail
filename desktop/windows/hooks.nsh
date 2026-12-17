!include "LogicLib.nsh"

; Note: Tauri's `installer.nsi` includes this file BEFORE defining PRODUCTNAME,
; MAINBINARYNAME, MANUPRODUCTKEY, STARTMENUFOLDER, etc. Never place top-level
; `!define` directives for Tauri symbols outside `!macro ... !macroend`, or
; `makensis` will abort with "already defined" during `tauri build`.

!macro _UnificaMailRefreshShortcutIfExists ShortcutPath
  ${If} ${FileExists} "${ShortcutPath}"
    CreateShortcut "${ShortcutPath}" "$INSTDIR\${MAINBINARYNAME}.exe"
    !ifmacrodef SetLnkAppUserModelId
      !insertmacro SetLnkAppUserModelId "${ShortcutPath}"
    !endif
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
  !define /ifndef PRODUCTNAME "UnificaMail"
  !define /ifndef MANUPRODUCTKEY "Software\UnificaMail\UnificaMail"

  ; Migrate legacy `<= 0.7.0` custom install directories stored under
  ; `Software\unificamailapp\UnificaMail` (before `bundle.publisher` was set to `"UnificaMail"`).
  ; Only run in non-interactive update/passive/silent modes so interactive GUI
  ; installs always honor the folder the user just chose on the Directory page.
  ${If} $UpdateMode = 1
  ${OrIf} $PassiveMode = 1
  ${OrIf} ${Silent}
    ReadRegStr $R8 SHCTX "${MANUPRODUCTKEY}" ""
    ${If} $R8 == ""
      ReadRegStr $R9 SHCTX "Software\unificamailapp\${PRODUCTNAME}" ""
      ${If} $R9 != ""
      ${AndIf} ${FileExists} "$R9\*.*"
        StrCpy $INSTDIR "$R9"
        SetOutPath "$INSTDIR"
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !define /ifndef MAINBINARYNAME "unificamail-desktop"
  !define /ifndef PRODUCTNAME "UnificaMail"

  ; Register UnificaMail as a selectable Default Programs email handler for `mailto:`
  ; under SHCTX (HKCU for currentUser installs) without touching the shared
  ; `Software\Classes\mailto` key.
  WriteRegStr SHCTX "Software\Classes\UnificaMail.mailto" "" "URL:MailTo Protocol"
  WriteRegStr SHCTX "Software\Classes\UnificaMail.mailto" "URL Protocol" ""
  WriteRegStr SHCTX "Software\Classes\UnificaMail.mailto\DefaultIcon" "" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  WriteRegStr SHCTX "Software\Classes\UnificaMail.mailto\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  WriteRegStr SHCTX "Software\Clients\Mail\UnificaMail" "" "UnificaMail"
  WriteRegStr SHCTX "Software\Clients\Mail\UnificaMail\Capabilities" "ApplicationName" "UnificaMail"
  WriteRegStr SHCTX "Software\Clients\Mail\UnificaMail\Capabilities" "ApplicationDescription" "The local-first, AI-native email client"
  WriteRegStr SHCTX "Software\Clients\Mail\UnificaMail\Capabilities\URLAssociations" "mailto" "UnificaMail.mailto"

  WriteRegStr SHCTX "Software\RegisteredApplications" "UnificaMail" "Software\Clients\Mail\UnificaMail\Capabilities"

  ; Clean up the obsolete pre-0.7.1 publisher install-location key so future
  ; updates read only `${MANUPRODUCTKEY}`.
  DeleteRegKey SHCTX "Software\unificamailapp\${PRODUCTNAME}"
  DeleteRegKey /ifempty SHCTX "Software\unificamailapp"

  ; Refresh existing shortcuts so users whose install directory changed (for
  ; example across 0.7.0 -> 0.7.1+) do not keep launching an older binary.
  ; Guarded by `${FileExists}` so deleted shortcuts are never recreated.
  SetOutPath "$INSTDIR"
  !insertmacro _UnificaMailRefreshShortcutIfExists "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  !ifdef STARTMENUFOLDER
    !if "${STARTMENUFOLDER}" != ""
      !insertmacro _UnificaMailRefreshShortcutIfExists "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
    !endif
  !endif
  !insertmacro _UnificaMailRefreshShortcutIfExists "$DESKTOP\${PRODUCTNAME}.lnk"

  ; Refresh existing login autostart entry (owned by `desktop/src/autostart/windows.rs`
  ; under HKCU) without touching `StartupApproved\Run`.
  ReadRegStr $R8 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.unificamail.desktop.autostart"
  ${If} $R8 != ""
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.unificamail.desktop.autostart" '"$INSTDIR\${MAINBINARYNAME}.exe" --unificamail-autostart'
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  !define /ifndef PRODUCTNAME "UnificaMail"

  ; Remove only UnificaMail-owned keys; never delete the shared `Software\Classes\mailto`.
  DeleteRegValue SHCTX "Software\RegisteredApplications" "UnificaMail"
  DeleteRegKey SHCTX "Software\Clients\Mail\UnificaMail"
  DeleteRegKey SHCTX "Software\Classes\UnificaMail.mailto"
  DeleteRegKey SHCTX "Software\unificamailapp\${PRODUCTNAME}"
  DeleteRegKey /ifempty SHCTX "Software\unificamailapp"
!macroend
