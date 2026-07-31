param([string]$Out = "$env:TEMP\skynet-capture.png", [string]$Title = 'SKYNET', [long]$Hwnd = 0)

Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Cap {
  [DllImport("user32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern IntPtr FindWindow(string cls, string name);
  [DllImport("user32.dll")]
  public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")]
  public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdc, uint flags);
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

if ($Hwnd -ne 0) {
  $hwnd = [IntPtr]$Hwnd
} else {
  $hwnd = [Win32Cap]::FindWindow($null, $Title)
  if ($hwnd -eq [IntPtr]::Zero) {
    # frameless/layered windows are easier to reach through the owning process
    $proc = @(Get-Process | Where-Object { $_.MainWindowTitle -eq $Title })[0]
    if ($null -ne $proc) { $hwnd = $proc.MainWindowHandle }
  }
}
if ($null -eq $hwnd -or $hwnd -eq [IntPtr]::Zero) { Write-Output "WINDOW NOT FOUND: $Title"; exit 1 }

$rect = New-Object Win32Cap+RECT
[void][Win32Cap]::GetWindowRect($hwnd, [ref]$rect)
$w = $rect.Right - $rect.Left
$h = $rect.Bottom - $rect.Top
if ($w -le 0 -or $h -le 0) { Write-Output "BAD RECT $w x $h"; exit 1 }

$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [Win32Cap]::PrintWindow($hwnd, $hdc, 2)  # PW_RENDERFULLCONTENT
$g.ReleaseHdc($hdc)
$g.Dispose()

# PrintWindow can come back empty on GPU-composited windows — detect and fall back
$sample = 0
for ($x = 0; $x -lt $w; $x += 40) {
  for ($y = 0; $y -lt $h; $y += 40) {
    $p = $bmp.GetPixel($x, $y)
    if ($p.R + $p.G + $p.B -gt 24) { $sample++ }
  }
}

if (-not $ok -or $sample -lt 8) {
  $bmp.Dispose()
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($rect.Left, $rect.Top, 0, 0, (New-Object System.Drawing.Size($w, $h)))
  $g.Dispose()
  Write-Output "fallback=screen"
} else {
  Write-Output "fallback=none"
}

$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "saved $Out ($w x $h) lit=$sample"
