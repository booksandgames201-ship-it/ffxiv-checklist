# Generates the app icons without any extra installs.
Add-Type -AssemblyName System.Drawing

$dir = Join-Path $PSScriptRoot "..\assets\icons"

function New-Icon {
  param([int]$Size, [string]$Path)

  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(255, 10, 12, 15))

  $k = [double]$Size / 512.0
  function P([double]$x, [double]$y) {
    New-Object System.Drawing.PointF([float]($x * $k), [float]($y * $k))
  }

  $crystal = [System.Drawing.PointF[]]@(
    (P 256 54), (P 356 188), (P 328 352), (P 256 458), (P 184 352), (P 156 188)
  )
  $facet = [System.Drawing.PointF[]]@(
    (P 256 54), (P 356 188), (P 256 224), (P 156 188)
  )

  $rect = New-Object System.Drawing.RectangleF(
    [float](120 * $k), [float](40 * $k), [float](280 * $k), [float](430 * $k))
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 242, 230, 198),
    [System.Drawing.Color]::FromArgb(255, 130, 114, 78),
    [float]90.0)

  $g.FillPolygon($brush, $crystal)

  $facetBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(135, 255, 250, 232))
  $g.FillPolygon($facetBrush, $facet)

  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(210, 216, 199, 154), [float](3 * $k))
  $g.DrawPolygon($pen, $crystal)

  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

New-Icon -Size 192 -Path (Join-Path $dir "icon-192.png")
New-Icon -Size 512 -Path (Join-Path $dir "icon-512.png")
Write-Output "icons written"
