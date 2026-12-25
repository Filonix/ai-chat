# Generates PWA icons (PNG) without external dependencies.
# Usage (Windows PowerShell): powershell -ExecutionPolicy Bypass -File scripts/generate-icons.ps1
Add-Type -AssemblyName System.Drawing

function New-RoundedPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function New-Star([float]$cx, [float]$cy, [float]$outer, [float]$inner) {
  $points = New-Object System.Collections.Generic.List[System.Drawing.PointF]
  for ($i = 0; $i -lt 8; $i++) {
    $radius = if ($i % 2 -eq 0) { $outer } else { $inner }
    $angle = (-90 + $i * 45) * [Math]::PI / 180
    $points.Add((New-Object System.Drawing.PointF([float]($cx + $radius * [Math]::Cos($angle)), [float]($cy + $radius * [Math]::Sin($angle)))))
  }
  return $points.ToArray()
}

function New-Icon([int]$size, [string]$outPath, [float]$pad) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  $rect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(99, 102, 241),
    [System.Drawing.Color]::FromArgb(14, 165, 233),
    45.0
  )
  $g.FillRectangle($bg, $rect)

  $inner = $size * (1 - 2 * $pad)
  $x0 = $size * $pad
  $y0 = $size * $pad
  $bw = $inner
  $bh = $inner * 0.70
  $radius = $inner * 0.19

  $bubble = New-RoundedPath $x0 ($y0 + $inner * 0.02) $bw $bh $radius
  $g.FillPath([System.Drawing.Brushes]::White, $bubble)

  $tail = @(
    (New-Object System.Drawing.PointF([float]($x0 + $inner * 0.24), [float]($y0 + $inner * 0.02 + $bh * 0.90))),
    (New-Object System.Drawing.PointF([float]($x0 + $inner * 0.20), [float]($y0 + $inner * 0.02 + $bh + $inner * 0.19))),
    (New-Object System.Drawing.PointF([float]($x0 + $inner * 0.48), [float]($y0 + $inner * 0.02 + $bh * 0.93)))
  )
  $g.FillPolygon([System.Drawing.Brushes]::White, $tail)

  $starRect = New-Object System.Drawing.RectangleF($x0, ($y0 + $inner * 0.02), $bw, $bh)
  $starBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $starRect,
    [System.Drawing.Color]::FromArgb(99, 102, 241),
    [System.Drawing.Color]::FromArgb(14, 165, 233),
    45.0
  )
  $cx = $x0 + $bw * 0.5
  $cy = $y0 + $inner * 0.02 + $bh * 0.5
  $outer = $inner * 0.215
  $star = New-Star $cx $cy $outer ($outer * 0.42)
  $g.FillPolygon($starBrush, $star)

  $g.Dispose()
  $bg.Dispose()
  $starBrush.Dispose()
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

$root = Split-Path -Parent $PSScriptRoot
$icons = Join-Path $root 'public\icons'
New-Item -ItemType Directory -Force -Path $icons | Out-Null

New-Icon 192 (Join-Path $icons 'icon-192.png') 0.15
New-Icon 512 (Join-Path $icons 'icon-512.png') 0.15
New-Icon 512 (Join-Path $icons 'icon-512-maskable.png') 0.25
New-Icon 180 (Join-Path $root 'public\apple-touch-icon.png') 0.15
New-Icon 64 (Join-Path $root 'public\favicon-64.png') 0.15

Write-Host 'Icons generated.'
