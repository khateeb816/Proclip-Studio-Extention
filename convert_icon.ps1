Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile('d:\Proclip-Studio-Extention\icons\logo.jpeg')
$bmp = New-Object System.Drawing.Bitmap($img)
$bmp.Save('d:\Proclip-Studio-Extention\icons\logo.png', [System.Drawing.Imaging.ImageFormat]::Png)
$img.Dispose()
$bmp.Dispose()
Write-Host "Converted successfully to logo.png"
