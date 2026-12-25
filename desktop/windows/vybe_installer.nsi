; ============================================================================
; Vybe Music — Full-Fledged Local Windows Setup Wizard (NSIS Modern UI 2)
;
; Installs Vybe Music locally into a folder named "Vybe Music":
;   Default: %LOCALAPPDATA%\Vybe Music (or <Chosen Path>\Vybe Music via Browse...)
;
; Installed contents inside "Vybe Music\":
;   - Vybe Music.exe            (Native 64-bit Win32 + WebView2 desktop window)
;   - WebView2Loader.dll        (Official Microsoft WebView2 x64 loader)
;   - vybe-server.ps1           (Self-contained local music engine on 127.0.0.1:47821)
;   - vybe.ico                  (Custom Vybe Music icon)
;   - app\*                     (Complete compiled offline-ready Vybe Music app)
;   - UserData\                 (Created on launch for local library & offline cache)
;   - Uninstall Vybe Music.exe  (Native Windows uninstaller)
;
; Opening "Open file location" from the Desktop shortcut, Start Menu shortcut,
; Taskbar, or Task Manager opens ...\Vybe Music\ directly showing all local files.
; ============================================================================

Unicode True
!include "MUI2.nsh"
!include "FileFunc.nsh"

!define APP_NAME "Vybe Music"
!define APP_VERSION "2.0.0"
!define APP_PUBLISHER "Vybe Music"
!define APP_EXE "Vybe Music.exe"
!define UNINSTALL_EXE "Uninstall Vybe Music.exe"
!define UNINSTALL_REG_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\VybeMusic"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "${OUT_FILE}"
; Note: Trailing "\Vybe Music" tells NSIS to automatically append "\Vybe Music"
; whenever the user picks a different parent folder with Browse...
InstallDir "$LOCALAPPDATA\Vybe Music"
InstallDirRegKey HKCU "${UNINSTALL_REG_KEY}" "InstallLocation"
RequestExecutionLevel user
ShowInstDetails show
ShowUninstDetails show
SetCompressor /SOLID lzma

; Windows PE Version Info metadata
VIProductVersion "2.0.0.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "FileDescription" "${APP_NAME} Setup Wizard"
VIAddVersionKey "FileVersion" "${APP_VERSION}.0"
VIAddVersionKey "ProductVersion" "${APP_VERSION}.0"
VIAddVersionKey "LegalCopyright" "${APP_PUBLISHER}"

; Modern UI 2 Branding, Installer File Icon & Wizard Logo Bitmaps
!define MUI_ABORTWARNING
!define MUI_ICON "${SRC_DIR}\vybe.ico"
!define MUI_UNICON "${SRC_DIR}\vybe.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "${SRC_DIR}\installer_header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "${SRC_DIR}\installer_header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${SRC_DIR}\installer_sidebar.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${SRC_DIR}\installer_sidebar.bmp"

; Welcome Page customization
!define MUI_WELCOMEPAGE_TITLE "Welcome to ${APP_NAME} Setup"
!define MUI_WELCOMEPAGE_TEXT "Setup will install ${APP_NAME} ${APP_VERSION} locally on your laptop inside a dedicated Vybe Music folder.$\r$\n$\r$\n- Native Windows desktop app (Vybe Music.exe) — not a web browser tab$\r$\n- Free, ad-free full-length music streaming & local offline library$\r$\n- Hand-drawn sketchbook UI with Dark Chalkboard & Light Paper themes$\r$\n- Choose your own install location and shortcuts$\r$\n$\r$\nClick Next to continue."

; Directory Page customization
!define MUI_DIRECTORYPAGE_TEXT_TOP "Setup will install ${APP_NAME} locally into the folder shown below. Click Browse to choose another drive or folder (files will be placed inside a Vybe Music folder)."

; Finish Page customization
!define MUI_FINISHPAGE_TITLE "${APP_NAME} is Installed"
!define MUI_FINISHPAGE_TEXT "${APP_NAME} has been installed locally inside your Vybe Music folder.$\r$\n$\r$\nClick Finish to close Setup and open ${APP_NAME}."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${APP_NAME}"

; Installer Wizard Pages
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "${SRC_DIR}\license.txt"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

; Uninstaller Wizard Pages
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "English"

; ============================================================================
; Install Sections
; ============================================================================

Section "Vybe Music Desktop App (Required)" SecCore
  SectionIn RO

  ; Close any running Vybe Music desktop window cleanly before updating files
  nsExec::ExecToStack 'taskkill /F /IM "Vybe Music.exe"'
  Pop $0
  Pop $1

  SetOutPath "$INSTDIR"

  ; Install native 64-bit Win32 + WebView2 desktop app directly inside "Vybe Music\"
  File "${STAGE_DIR}\Vybe Music.exe"
  File "${STAGE_DIR}\WebView2Loader.dll"
  File "${STAGE_DIR}\vybe.ico"

  ; Install complete compiled offline-ready local app files inside "Vybe Music\app\"
  SetOutPath "$INSTDIR\app"
  File /r "${STAGE_DIR}\app\*.*"

  SetOutPath "$INSTDIR"

  ; Generate native Windows Uninstaller inside the Vybe Music folder
  WriteUninstaller "$INSTDIR\${UNINSTALL_EXE}"

  ; Calculate installed size (in KB) for Windows Settings -> Apps
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0

  ; Register in Windows Settings -> Apps -> Installed Apps (per-user HKCU)
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "DisplayIcon" "$INSTDIR\vybe.ico,0"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "UninstallString" '"$INSTDIR\${UNINSTALL_EXE}"'
  WriteRegStr HKCU "${UNINSTALL_REG_KEY}" "QuietUninstallString" '"$INSTDIR\${UNINSTALL_EXE}" /S'
  WriteRegDWORD HKCU "${UNINSTALL_REG_KEY}" "EstimatedSize" "$0"
  WriteRegDWORD HKCU "${UNINSTALL_REG_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_REG_KEY}" "NoRepair" 1

  ; Notify Windows Explorer & Taskbar to immediately refresh cached app icons
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Desktop Shortcut" SecDesktop
  SetOutPath "$INSTDIR"
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\vybe.ico" 0 SW_SHOWNORMAL "" "Vybe Music - Free, Ad-Free Native Desktop Music App"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Start Menu Shortcuts" SecStartMenu
  SetOutPath "$INSTDIR"
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\vybe.ico" 0 SW_SHOWNORMAL "" "Vybe Music - Free, Ad-Free Native Desktop Music App"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\Uninstall ${APP_NAME}.lnk" "$INSTDIR\${UNINSTALL_EXE}" "" "$INSTDIR\vybe.ico" 0
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section /o "Launch Vybe Music at Windows Startup" SecStartup
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VybeMusic" '"$INSTDIR\${APP_EXE}"'
SectionEnd

; Component descriptions shown on hover in the Components page
LangString DESC_SecCore ${LANG_ENGLISH} "Core native Vybe Music desktop app (Vybe Music.exe), embedded WebView2 loader, local music engine, and offline library installed inside your Vybe Music folder."
LangString DESC_SecDesktop ${LANG_ENGLISH} "Adds a Vybe Music shortcut directly to your Windows Desktop."
LangString DESC_SecStartMenu ${LANG_ENGLISH} "Adds Vybe Music and Uninstall shortcuts to your Windows Start Menu."
LangString DESC_SecStartup ${LANG_ENGLISH} "Automatically starts Vybe Music when you sign into Windows."

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecCore} $(DESC_SecCore)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} $(DESC_SecDesktop)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartMenu} $(DESC_SecStartMenu)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartup} $(DESC_SecStartup)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

; ============================================================================
; Uninstaller Section
; ============================================================================

Section "Uninstall"
  ; Close running Vybe Music desktop window before deleting files
  nsExec::ExecToStack 'taskkill /F /IM "Vybe Music.exe"'
  Pop $0
  Pop $1

  ; Remove shortcuts and registry entries
  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APP_NAME}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VybeMusic"
  DeleteRegKey HKCU "${UNINSTALL_REG_KEY}"

  ; Remove installed files and the Vybe Music directory
  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\vybe.ico"
  Delete "$INSTDIR\vybe-server.ps1"
  Delete "$INSTDIR\${UNINSTALL_EXE}"
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\UserData"
  RMDir /r "$INSTDIR\Profile"
  RMDir "$INSTDIR"
SectionEnd
