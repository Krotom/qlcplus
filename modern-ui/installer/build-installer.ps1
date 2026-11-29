<#
  Builds the distributable QLC+ Modern: an NSIS installer and a portable zip.

    powershell -File installer\build-installer.ps1

  What goes in (a clean copy is staged under dist\stage, nothing in the sources is touched):
    * the application folder (-AppDir): exe, Qt, plugins, fixtures, the stock web files ... without the old
      backup files (*.old*, *.bad) that pile up there when swapping builds,
    * the freshly built qlcplus5.exe and qlcplusengine.dll (-BuildDir), unless -NoOverlay is given,
    * the modern web interface (-UiDir, the "public" folder of this project) as Web\modern-ui,
    * the quick start notes, the license and the example project.

  Needs makensis (NSIS), found on the PATH or in the usual places (w64devkit and the NSIS installer both have it).
#>
param(
  [string]$AppDir = 'C:\QLC+5-patched',
  [string]$BuildDir = 'C:\qlcbuild\build',
  [string]$UiDir = (Join-Path $PSScriptRoot '..\public'),
  [string]$Project = (Join-Path $PSScriptRoot '..\stage-config\stage.qxw'),
  [string]$IconFile = (Join-Path $PSScriptRoot '..\..\resources\icons\qlcplus.ico'),
  [string]$OutDir = (Join-Path $PSScriptRoot '..\dist'),
  # the version of the build: modern-ui\VERSION (for example 5.4.0-modern.1), unless given
  [string]$Version = $(if (Test-Path (Join-Path $PSScriptRoot '..\VERSION')) { (Get-Content (Join-Path $PSScriptRoot '..\VERSION') -Raw).Trim() } else { '5.4.0' }),
  # makensis.exe, when it is not in the usual places or on the PATH
  [string]$MakeNsis = '',
  [switch]$NoOverlay,
  [switch]$SkipZip
)
$ErrorActionPreference = 'Stop'

function Need($path, $what) { if (-not (Test-Path $path)) { throw "$what not found: $path" } }

Need (Join-Path $AppDir 'qlcplus5.exe') 'The application folder (qlcplus5.exe)'
Need (Join-Path $AppDir 'Web\webaccess-v5.html') 'The stock web files (Web\webaccess-v5.html)'
Need (Join-Path $UiDir 'index.html') 'The modern web interface (index.html)'
Need $Project 'The example project'

$makensis = $null
if ($MakeNsis -and (Test-Path $MakeNsis)) { $makensis = $MakeNsis }
# the official NSIS installation first, then whatever is on the PATH (w64devkit has one too)
if (-not $makensis) {
  foreach ($p in 'C:\Program Files (x86)\NSIS\makensis.exe', 'C:\Program Files\NSIS\makensis.exe') {
    if (Test-Path $p) { $makensis = $p; break }
  }
}
if (-not $makensis) { $makensis = (Get-Command makensis -ErrorAction SilentlyContinue).Source }
if (-not $makensis) { $makensis = 'C:\w64devkit\bin\makensis.exe' }
if (-not (Test-Path $makensis)) { $makensis = $null }
if (-not $makensis) { throw 'makensis (NSIS) was not found' }

New-Item -ItemType Directory -Force $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path
$UiDir = (Resolve-Path $UiDir).Path
$stageRoot = Join-Path $OutDir 'stage'
$appStage = Join-Path $stageRoot 'QLC+_Modern'
$exStage = Join-Path $stageRoot 'examples'
New-Item -ItemType Directory -Force $appStage, $exStage | Out-Null

function Sync($src, $dst, $extra) {
  # /MIR also drops what is no longer in the source, so a rerun never keeps stale files
  robocopy $src $dst /MIR /NFL /NDL /NJH /NJS /NP @extra | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed ($LASTEXITCODE): $src" }
}

Write-Host 'Staging the application ...'
Sync $AppDir $appStage @('/XF', '*.old*', '*.bad', '*.bak', '*.log', '*.tmp', '/XD', 'modern-ui', 'Examples')

if (-not $NoOverlay) {
  $exe = Join-Path $BuildDir 'qmlui\qlcplus5.exe'
  $dll = Join-Path $BuildDir 'engine\src\qlcplusengine.dll'
  Need $exe 'The built qlcplus5.exe'
  Need $dll 'The built qlcplusengine.dll'
  Copy-Item $exe $appStage -Force
  Copy-Item $dll $appStage -Force
  Write-Host ('  using the build in {0} ({1:N0} bytes, {2})' -f $BuildDir, (Get-Item $exe).Length, (Get-Item $exe).LastWriteTime)
}

Write-Host 'Staging the modern web interface ...'
Sync $UiDir (Join-Path $appStage 'Web\modern-ui') @('/XF', 'package.json')

# The custom fixture definitions live in the user's fixture folder, not in the application folder, so they would be
# missing on another computer (and the example project would open without its fixtures). The copy the application
# really loads is used, the reference copy in stage-config if there is none.
$fixtureNames = 'MARK-COB-SPOT.qxf', 'MARK-MOVILED-BEAM-150.qxf'
$userFixtures = Join-Path $env:USERPROFILE 'QLC+\Fixtures'
$fixturesTarget = Join-Path $appStage 'Fixtures\MARK'
New-Item -ItemType Directory -Force $fixturesTarget | Out-Null
foreach ($name in $fixtureNames) {
  $src = Join-Path $userFixtures $name
  if (-not (Test-Path $src)) { $src = Join-Path $PSScriptRoot "..\stage-config\$name" }
  Need $src "The fixture definition $name"
  Copy-Item $src (Join-Path $fixturesTarget $name) -Force
  Write-Host "  fixture $name from $((Resolve-Path $src).Path)"
}

Copy-Item (Join-Path $PSScriptRoot 'README-modern.txt') $appStage -Force
Copy-Item (Join-Path $PSScriptRoot 'apache_2.0.txt') (Join-Path $appStage 'LICENSE-APACHE-2.0.txt') -Force
Copy-Item $Project (Join-Path $exStage 'stage.qxw') -Force

# what the uninstaller removes: the top level items of the application folder, nothing else
$items = foreach ($i in Get-ChildItem $appStage -Force) {
  if ($i.PSIsContainer) { 'RMDir /r "$INSTDIR\{0}"' -f $i.Name } else { 'Delete "$INSTDIR\{0}"' -f $i.Name }
}
$uninst = Join-Path $stageRoot 'uninstall-items.nsh'
Set-Content -Path $uninst -Value $items -Encoding ascii

$bytes = (Get-ChildItem $appStage -Recurse -File | Measure-Object Length -Sum).Sum
$kb = [int][math]::Ceiling($bytes / 1KB)
# the four numbers of the version resource: 5.4.0-modern.2 -> 5.4.0.2
$vi = if ($Version -match '^(\d+)\.(\d+)\.(\d+)(?:-modern\.(\d+))?$') { "$($Matches[1]).$($Matches[2]).$($Matches[3]).$(if ($Matches[4]) { $Matches[4] } else { 0 })" } else { '5.4.0.0' }

Write-Host ('Staged {0:N1} MB. Building the installer ...' -f ($bytes / 1MB))
$setup = Join-Path $OutDir "QLC+_Modern_${Version}_Setup.exe"
$nsiArgs = @('/V2', "/DSTAGE=$appStage", "/DEXAMPLES=$exStage", "/DUNINSTITEMS=$uninst", "/DOUTFILE=$setup",
             "/DVERSION=$Version", "/DVIVERSION=$vi", "/DSIZEKB=$kb")
if (Test-Path $IconFile) { $nsiArgs += "/DICON=$IconFile" }
$nsiArgs += (Join-Path $PSScriptRoot 'qlcplus-modern.nsi')
Push-Location $PSScriptRoot
try { & $makensis @nsiArgs } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw "makensis failed ($LASTEXITCODE)" }

$results = @($setup)
if (-not $SkipZip) {
  Write-Host 'Building the portable zip ...'
  $zip = Join-Path $OutDir "QLC+_Modern_${Version}_portable.zip"
  Compress-Archive -Path $appStage -DestinationPath $zip -CompressionLevel Optimal -Force
  $results += $zip
}

Write-Host ''
foreach ($r in $results) {
  $f = Get-Item $r
  '{0}  {1,7:N1} MB  sha256 {2}' -f $f.Name, ($f.Length / 1MB), (Get-FileHash $r -Algorithm SHA256).Hash
}
