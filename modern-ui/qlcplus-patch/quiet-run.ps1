# Test instance that stays out of the way: the window is created far off the screen (never in front of what the user is
# doing), is not activated, and the process runs at low priority. Screenshots use PrintWindow, clicks use window messages.
#   -Steps 'wait:ms;click:X,Y;shot:name'  (X,Y are pixel positions in the 1500x900 window)
#   -Debug adds -d (qDebug/qWarning to the stderr file). -Hold keeps the instance alive for that many ms after the steps,
#   for scripts that talk to the web server (port 9500) while it runs.
param([string]$Workspace, [string]$Tag, [string]$Steps = 'wait:1000', [switch]$Debug, [int]$Hold = 0)
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class QR {
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
}
"@
$env:USERPROFILE = 'C:\qlcbuild\testprofile'
Get-Process qlcplus5 -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq 'C:\qlcbuild\run\qlcplus5.exe' } | Stop-Process -Force
Start-Sleep -Seconds 1
$err = "C:\qlcbuild\shots\$Tag-stderr.txt"
$args = @(); if ($Debug) { $args += '-d' }
$args += @('-qwindowgeometry', '1500x900-4000+0', '-w', '--wp', '9500', '-3', '-o', $Workspace)
$p = Start-Process -FilePath 'C:\qlcbuild\run\qlcplus5.exe' -ArgumentList $args -WorkingDirectory 'C:\qlcbuild\run' -RedirectStandardError $err -RedirectStandardOutput "C:\qlcbuild\shots\$Tag-stdout.txt" -PassThru -WindowStyle Minimized
try { $p.PriorityClass = 'BelowNormal' } catch {}
$deadline = (Get-Date).AddSeconds(60)
do { Start-Sleep -Milliseconds 500; $p.Refresh() } while ($p.MainWindowHandle -eq [IntPtr]::Zero -and (Get-Date) -lt $deadline)
$h = $p.MainWindowHandle
# SW_SHOWNOACTIVATE, then far off screen, without activating, size kept
[QR]::ShowWindow($h, 4) | Out-Null
[QR]::SetWindowPos($h, [IntPtr]1, -4000, 0, 1500, 900, 0x0010) | Out-Null   # HWND_BOTTOM, SWP_NOACTIVATE
Start-Sleep -Seconds 8
function Client-Offset {
  $r = New-Object QR+RECT; [QR]::GetWindowRect($h, [ref]$r) | Out-Null
  $pt = New-Object QR+POINT; [QR]::ClientToScreen($h, [ref]$pt) | Out-Null
  return @(($pt.X - $r.Left), ($pt.Y - $r.Top))
}
foreach ($step in ($Steps -split ';')) {
  $kind, $arg = $step -split ':', 2
  switch ($kind) {
    'wait' { Start-Sleep -Milliseconds ([int]$arg) }
    'click' {
      $n = $arg -split ','
      $o = Client-Offset
      $x = [int]$n[0] - $o[0]; $y = [int]$n[1] - $o[1]
      $lp = [IntPtr](($y -shl 16) -bor ($x -band 0xFFFF))
      [QR]::PostMessage($h, 0x0200, [IntPtr]0, $lp) | Out-Null
      Start-Sleep -Milliseconds 150
      [QR]::PostMessage($h, 0x0201, [IntPtr]1, $lp) | Out-Null
      Start-Sleep -Milliseconds 80
      [QR]::PostMessage($h, 0x0202, [IntPtr]0, $lp) | Out-Null
      Start-Sleep -Milliseconds 700
    }
    'scroll' {
      # scroll:X,Y,CLICKS (negative = down), sent as a wheel message to the window
      $n = $arg -split ','
      $o = Client-Offset
      $r = New-Object QR+RECT; [QR]::GetWindowRect($h, [ref]$r) | Out-Null
      $sx = $r.Left + $o[0] + [int]$n[0]; $sy = $r.Top + $o[1] + [int]$n[1]
      $lp = [IntPtr](($sy -shl 16) -bor ($sx -band 0xFFFF))
      $wp = [IntPtr]((([int]$n[2] * 120) -band 0xFFFF) -shl 16)
      [QR]::PostMessage($h, 0x020A, $wp, $lp) | Out-Null
      Start-Sleep -Milliseconds 700
    }
    'type' {
      # type:TEXT  (characters sent to the window as WM_CHAR; {ENTER} presses Enter, {TAB} Tab)
      foreach ($part in ($arg -split '({ENTER}|{TAB}|{BS}|{CTRLA})')) {
        if ($part -eq '{ENTER}') { [QR]::PostMessage($h, 0x0100, [IntPtr]0x0D, [IntPtr]0) | Out-Null; [QR]::PostMessage($h, 0x0101, [IntPtr]0x0D, [IntPtr]0) | Out-Null }
        elseif ($part -eq '{TAB}') { [QR]::PostMessage($h, 0x0100, [IntPtr]0x09, [IntPtr]0) | Out-Null; [QR]::PostMessage($h, 0x0101, [IntPtr]0x09, [IntPtr]0) | Out-Null }
        elseif ($part -eq '{BS}') { [QR]::PostMessage($h, 0x0100, [IntPtr]0x08, [IntPtr]0) | Out-Null; [QR]::PostMessage($h, 0x0101, [IntPtr]0x08, [IntPtr]0) | Out-Null }
        elseif ($part -eq '{CTRLA}') { [QR]::PostMessage($h, 0x0102, [IntPtr]1, [IntPtr]0) | Out-Null }
        else { foreach ($c in $part.ToCharArray()) { [QR]::PostMessage($h, 0x0102, [IntPtr][int]$c, [IntPtr]0) | Out-Null; Start-Sleep -Milliseconds 40 } }
        Start-Sleep -Milliseconds 120
      }
      Start-Sleep -Milliseconds 500
    }
    'close' { [QR]::PostMessage($h, 0x0010, [IntPtr]0, [IntPtr]0) | Out-Null; Start-Sleep -Milliseconds 1500 }   # window close: the app asks about unsaved changes
    'shot' {
      $r = New-Object QR+RECT; [QR]::GetWindowRect($h, [ref]$r) | Out-Null
      $w = $r.Right - $r.Left; $hh = $r.Bottom - $r.Top
      $bmp = New-Object System.Drawing.Bitmap $w, $hh
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $hdc = $g.GetHdc(); [QR]::PrintWindow($h, $hdc, 2) | Out-Null; $g.ReleaseHdc($hdc)
      $bmp.Save("C:\qlcbuild\shots\$Tag-$arg.png", [System.Drawing.Imaging.ImageFormat]::Png)
      $g.Dispose(); $bmp.Dispose()
      "shot $Tag-$arg"
    }
  }
}
if ($Hold -gt 0) { Start-Sleep -Milliseconds $Hold }
Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
