Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot '..\build\icon-src'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-CyberdyneIcon([int]$s, [string]$path) {
  $bmp = New-Object System.Drawing.Bitmap($s, $s)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  $m = $s * 0.04
  $w = $s - 2 * $m
  $h = $w * 0.78
  $top = ($s - $h) / 2.0
  $apex = New-Object System.Drawing.PointF(([float]($s / 2.0)), ([float]$top))
  $bl   = New-Object System.Drawing.PointF(([float]$m), ([float]($top + $h)))
  $br   = New-Object System.Drawing.PointF(([float]($s - $m)), ([float]($top + $h)))

  $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 236, 16, 16))
  $g.FillPolygon($brush, @($apex, $br, $bl))

  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 0, 0, 0)), ([float]($s * 0.06))
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

  # Y-split: junction sits below mid-height, arms run up the slanted edges.
  $cx = [float]($s / 2.0)
  $cy = [float]($top + $h * 0.60)
  $t = 0.42
  $center = New-Object System.Drawing.PointF($cx, $cy)
  $bottomMid = New-Object System.Drawing.PointF($cx, ([float]($top + $h)))
  $lmid = New-Object System.Drawing.PointF(([float]($apex.X + ($bl.X - $apex.X) * $t)), ([float]($apex.Y + ($bl.Y - $apex.Y) * $t)))
  $rmid = New-Object System.Drawing.PointF(([float]($apex.X + ($br.X - $apex.X) * $t)), ([float]($apex.Y + ($br.Y - $apex.Y) * $t)))

  $g.DrawLine($pen, $center, $bottomMid)
  $g.DrawLine($pen, $center, $lmid)
  $g.DrawLine($pen, $center, $rmid)

  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

foreach ($size in 16, 24, 32, 48, 64, 128, 256) {
  New-CyberdyneIcon $size (Join-Path $outDir "icon-$size.png")
}
Write-Output "rendered $(@(Get-ChildItem $outDir -Filter *.png).Count) png sizes"
