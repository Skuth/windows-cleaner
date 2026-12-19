# Draws the app icon source (src-tauri/app-icon.png): a small disk map on a dark tile, with one
# field opened into free space. Run it, then `yarn tauri icon src-tauri/app-icon.png`.
param([string]$Output = (Join-Path $PSScriptRoot '..\src-tauri\app-icon.png'))

Add-Type -AssemblyName System.Drawing

$size = 1024
$bitmap = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = 'AntiAlias'
$graphics.PixelOffsetMode = 'HighQuality'
$graphics.CompositingQuality = 'HighQuality'
$graphics.Clear([System.Drawing.Color]::Transparent)

function New-Color([string]$hex, [int]$alpha = 255) {
    [System.Drawing.Color]::FromArgb($alpha, [System.Drawing.ColorTranslator]::FromHtml($hex))
}

function New-RoundedPath([single]$x, [single]$y, [single]$width, [single]$height, [single]$radius) {
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $diameter = 2 * $radius
    $path.AddArc($x, $y, $diameter, $diameter, 180, 90)
    $path.AddArc($x + $width - $diameter, $y, $diameter, $diameter, 270, 90)
    $path.AddArc($x + $width - $diameter, $y + $height - $diameter, $diameter, $diameter, 0, 90)
    $path.AddArc($x, $y + $height - $diameter, $diameter, $diameter, 90, 90)
    $path.CloseFigure()
    $path
}

function New-VerticalBrush([single]$y, [single]$height, $top, $bottom) {
    [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.PointF]::new(0, $y - 1), [System.Drawing.PointF]::new(0, $y + $height + 1), $top, $bottom)
}

# The dark tile: the ground of the app, where free space shows.
$base = New-RoundedPath 44 44 936 936 212
$brush = New-VerticalBrush 44 936 (New-Color '#252C37') (New-Color '#0C0F13')
$graphics.FillPath($brush, $base)
$brush.Dispose()
$rim = New-RoundedPath 47 47 930 930 209
$brush = New-VerticalBrush 44 936 (New-Color '#FFFFFF' 60) (New-Color '#FFFFFF' 10)
$pen = [System.Drawing.Pen]::new($brush, 6)
$graphics.DrawPath($pen, $rim)
$pen.Dispose(); $brush.Dispose()

# A category field: soft shadow underneath, a gradient fill, and light catching its upper edge.
function Add-Field([single]$x, [single]$y, [single]$width, [single]$height, [string]$top, [string]$bottom) {
    foreach ($step in 0..9) {
        $spread = $step * 2.2
        $shadow = New-RoundedPath ($x - $spread) ($y + 14 - $spread) ($width + 2 * $spread) ($height + 2 * $spread) (30 + $spread)
        $shade = [System.Drawing.SolidBrush]::new((New-Color '#000000' 11))
        $graphics.FillPath($shade, $shadow)
        $shade.Dispose(); $shadow.Dispose()
    }
    $field = New-RoundedPath $x $y $width $height 30
    $fill = New-VerticalBrush $y $height (New-Color $top) (New-Color $bottom)
    $graphics.FillPath($fill, $field)
    $fill.Dispose()
    $graphics.SetClip($field)
    $sheen = New-VerticalBrush $y ($height * 0.45) (New-Color '#FFFFFF' 58) (New-Color '#FFFFFF' 0)
    $graphics.FillRectangle($sheen, $x, $y, $width, $height * 0.45)
    $sheen.Dispose()
    $graphics.ResetClip()
    $field.Dispose()
}

function Add-Sparkle([single]$centerX, [single]$centerY, [single]$reach, [int]$alpha) {
    $waist = $reach * 0.2
    $points = foreach ($index in 0..7) {
        $angle = [math]::PI / 4 * $index
        $distance = if ($index % 2 -eq 0) { $reach } else { $waist }
        [System.Drawing.PointF]::new($centerX + [math]::Sin($angle) * $distance, $centerY - [math]::Cos($angle) * $distance)
    }
    $spark = [System.Drawing.SolidBrush]::new((New-Color '#FFFFFF' $alpha))
    $graphics.FillPolygon($spark, [System.Drawing.PointF[]]$points)
    $spark.Dispose()
}

# The map sits in a 660 px square, fields 26 px apart, in the proportions a treemap would give.
$left = 182; $top = 182
Add-Field $left $top 396 396 '#8CC6FB' '#559FEA'                       # Windows
Add-Field ($left + 422) $top 238 396 '#8BE6A1' '#4FC173'               # video and games
Add-Field $left ($top + 422) 268 238 '#F8DA6C' '#E2B436'               # installers

# The fourth field has been cleaned: only its outline is left, and the ground shows through.
$opened = New-RoundedPath ($left + 294 + 9) ($top + 422 + 9) (366 - 18) (238 - 18) 24
$hollow = [System.Drawing.SolidBrush]::new((New-Color '#07090C' 120))
$graphics.FillPath($hollow, $opened)
$hollow.Dispose()
$outline = [System.Drawing.Pen]::new((New-Color '#DEA9F1'), 17)
$outline.DashStyle = 'Custom'
$outline.DashPattern = [single[]](1.5, 1.3)
$outline.DashCap = 'Round'
$outline.StartCap = 'Round'
$outline.EndCap = 'Round'
$graphics.DrawPath($outline, $opened)
$outline.Dispose(); $opened.Dispose()
Add-Sparkle ($left + 294 + 196) ($top + 422 + 112) 62 245
Add-Sparkle ($left + 294 + 280) ($top + 422 + 66) 26 215

$graphics.Dispose()
$bitmap.Save((Resolve-Path (Split-Path $Output -Parent)).Path + '\' + (Split-Path $Output -Leaf), [System.Drawing.Imaging.ImageFormat]::Png)
$bitmap.Dispose()
"saved $Output"
