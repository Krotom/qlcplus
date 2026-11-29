; QLC+ Modern - Windows installer. Built by build-installer.ps1, which passes:
;   /DSTAGE=<folder with the files to install>   /DEXAMPLES=<folder with the example project>
;   /DUNINSTITEMS=<generated list of what the uninstaller removes>   /DOUTFILE=<installer to write>
;   /DVERSION=5.3.1  /DVIVERSION=5.3.1.0  /DSIZEKB=<installed size in KB>  /DICON=<qlcplus.ico>
;
; Installs for the current user (no administrator needed) and leaves the user's own data alone:
; projects, the user fixture and input profile folders and the settings stay when it is uninstalled.

Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "Sections.nsh"
!include "FileFunc.nsh"
!insertmacro GetParameters
!insertmacro GetOptions

!ifndef VERSION
  !define VERSION "5.3.1"
!endif
!ifndef VIVERSION
  !define VIVERSION "5.3.1.0"
!endif
!ifndef OUTFILE
  !define OUTFILE "QLC+_Modern_Setup.exe"
!endif
!ifndef SIZEKB
  !define SIZEKB 300000
!endif
!ifndef STAGE
  !error "pass /DSTAGE=<folder with the files to install>"
!endif
!ifndef EXAMPLES
  !error "pass /DEXAMPLES=<folder with the example project>"
!endif
!ifndef UNINSTITEMS
  !error "pass /DUNINSTITEMS=<list of what the uninstaller removes>"
!endif

!define APPNAME "QLC+ Modern"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\QLCPlusModern"
!define WEBURL "http://localhost:9999/"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\QLC+ Modern"
InstallDirRegKey HKCU "Software\qlcplus-modern" "Install_Dir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32

VIProductVersion "${VIVERSION}"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Apache License 2.0"

!ifdef ICON
  !define MUI_ICON "${ICON}"
!endif
!define MUI_UNICON "${NSISDIR}\Contrib\Graphics\Icons\nsis3-uninstall.ico"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_NODESC
!define MUI_LICENSEPAGE_TEXT_TOP "QLC+ is released under the Apache 2.0 license."

!define MUI_FINISHPAGE_RUN "$INSTDIR\qlcplus5.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start ${APPNAME}"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\README-modern.txt"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Show the quick start notes"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "apache_2.0.txt"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "${APPNAME}" SEC_MAIN
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "${STAGE}\*.*"

  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "Software\qlcplus-modern" "Install_Dir" "$INSTDIR"

  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "QLC+ (patched build with the modern web interface)"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\qlcplus5.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" ${SIZEKB}
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
SectionEnd

Section "Start menu shortcuts" SEC_START
  SetOutPath "$INSTDIR"
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\qlcplus5.exe"
  WriteINIStr "$SMPROGRAMS\${APPNAME}\${APPNAME} web interface.url" "InternetShortcut" "URL" "${WEBURL}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Quick start.lnk" "$INSTDIR\README-modern.txt"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Uninstall.lnk" "$INSTDIR\uninstall.exe"
SectionEnd

Section "Desktop shortcut" SEC_DESKTOP
  SetOutPath "$INSTDIR"
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\qlcplus5.exe"
SectionEnd

Section "Open .qxw and .qxf files with ${APPNAME}" SEC_ASSOC
  ; remember what the types were associated with, to give it back when uninstalling
  ReadRegStr $0 HKCU "Software\Classes\.qxw" ""
  ${If} $0 != "QLCPlusModern.Workspace"
    WriteRegStr HKCU "Software\qlcplus-modern" "PrevAssoc_qxw" $0
  ${EndIf}
  ReadRegStr $0 HKCU "Software\Classes\.qxf" ""
  ${If} $0 != "QLCPlusModern.Fixture"
    WriteRegStr HKCU "Software\qlcplus-modern" "PrevAssoc_qxf" $0
  ${EndIf}

  WriteRegStr HKCU "Software\Classes\.qxw" "" "QLCPlusModern.Workspace"
  WriteRegStr HKCU "Software\Classes\QLCPlusModern.Workspace" "" "QLC+ workspace"
  WriteRegStr HKCU "Software\Classes\QLCPlusModern.Workspace\DefaultIcon" "" "$INSTDIR\qlcplus5.exe,0"
  WriteRegStr HKCU "Software\Classes\QLCPlusModern.Workspace\shell\open\command" "" '"$INSTDIR\qlcplus5.exe" --open "%1"'

  WriteRegStr HKCU "Software\Classes\.qxf" "" "QLCPlusModern.Fixture"
  WriteRegStr HKCU "Software\Classes\QLCPlusModern.Fixture" "" "QLC+ fixture definition"
  WriteRegStr HKCU "Software\Classes\QLCPlusModern.Fixture\DefaultIcon" "" "$INSTDIR\qlcplus5.exe,0"
  WriteRegStr HKCU "Software\Classes\QLCPlusModern.Fixture\shell\open\command" "" '"$INSTDIR\qlcplus5.exe" --open "%1"'

  System::Call 'SHELL32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
SectionEnd

Section "Example project (the stage setup)" SEC_EXAMPLE
  SetOutPath "$INSTDIR\Examples"
  File "${EXAMPLES}\stage.qxw"
SectionEnd

; Installing over a running copy would fail halfway: ask to close it first.
; For scripted installs, switches unselect parts: /NOSTART /NODESKTOP /NOASSOC /NOEXAMPLE (with /S, and /D=<folder> last).
Function .onInit
  retry:
  nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq qlcplus5.exe" /NH | find /I "qlcplus5.exe"'
  Pop $0
  Pop $1
  ${If} $0 == 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "QLC+ is running. Close it, then press Retry." IDRETRY retry
    Abort
  ${EndIf}

  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/NOSTART" $R1
  ${IfNot} ${Errors}
    !insertmacro UnselectSection ${SEC_START}
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "/NODESKTOP" $R1
  ${IfNot} ${Errors}
    !insertmacro UnselectSection ${SEC_DESKTOP}
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "/NOASSOC" $R1
  ${IfNot} ${Errors}
    !insertmacro UnselectSection ${SEC_ASSOC}
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "/NOEXAMPLE" $R1
  ${IfNot} ${Errors}
    !insertmacro UnselectSection ${SEC_EXAMPLE}
  ${EndIf}
FunctionEnd

UninstPage uninstConfirm
UninstPage instfiles

Section "Uninstall"
  ; the files and folders of the application: a list written by the build script, nothing else is touched
  !include "${UNINSTITEMS}"

  Delete "$INSTDIR\Examples\stage.qxw"
  RMDir "$INSTDIR\Examples"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"

  RMDir /r "$SMPROGRAMS\${APPNAME}"
  Delete "$DESKTOP\${APPNAME}.lnk"

  DeleteRegKey HKCU "${UNINSTKEY}"

  ; file associations: only the ones that are ours, and what they were before comes back
  ReadRegStr $0 HKCU "Software\Classes\.qxw" ""
  ${If} $0 == "QLCPlusModern.Workspace"
    ReadRegStr $1 HKCU "Software\qlcplus-modern" "PrevAssoc_qxw"
    ${If} $1 == ""
      DeleteRegKey HKCU "Software\Classes\.qxw"
    ${Else}
      WriteRegStr HKCU "Software\Classes\.qxw" "" $1
    ${EndIf}
  ${EndIf}
  ReadRegStr $0 HKCU "Software\Classes\.qxf" ""
  ${If} $0 == "QLCPlusModern.Fixture"
    ReadRegStr $1 HKCU "Software\qlcplus-modern" "PrevAssoc_qxf"
    ${If} $1 == ""
      DeleteRegKey HKCU "Software\Classes\.qxf"
    ${Else}
      WriteRegStr HKCU "Software\Classes\.qxf" "" $1
    ${EndIf}
  ${EndIf}
  DeleteRegKey HKCU "Software\Classes\QLCPlusModern.Workspace"
  DeleteRegKey HKCU "Software\Classes\QLCPlusModern.Fixture"
  DeleteRegKey HKCU "Software\qlcplus-modern"

  System::Call 'SHELL32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
SectionEnd
