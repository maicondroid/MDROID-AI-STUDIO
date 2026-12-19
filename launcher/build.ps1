param([string]$OutputExe="MDROIDStart.exe")
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
$bitmap=New-Object System.Drawing.Bitmap 256,256
$g=[Drawing.Graphics]::FromImage($bitmap)
$g.SmoothingMode='AntiAlias'
$path=New-Object Drawing.Drawing2D.GraphicsPath
$path.AddArc(4,4,96,96,180,90)
$path.AddArc(156,4,96,96,270,90)
$path.AddArc(156,156,96,96,0,90)
$path.AddArc(4,156,96,96,90,90)
$path.CloseFigure()
$brush=[Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(15,12),[Drawing.Point]::new(211,235),[Drawing.Color]::FromArgb(142,252,202),[Drawing.Color]::FromArgb(28,181,164))
$g.FillPath($brush,$path)
$ink=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(12,34,37))
$g.FillPolygon($ink,[Drawing.Point[]]@('46,191','46,65','84,65','128,119','172,65','210,65','210,191','171,191','171,123','128,175','85,123','85,191'))
$g.Dispose()
$stream=New-Object IO.MemoryStream
$bitmap.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
$ico=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PSScriptRoot 'MDroid.ico')))
$ico.Write([byte[]]@(0,0,1,0,1,0,0,0,0,0,1,0,32,0))
$ico.Write([int]$stream.Length)
$ico.Write([int]22)
$ico.Write($stream.ToArray())
$ico.Close()
$bitmap.Dispose()
$stream.Dispose()
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:launcher\MDroid.ico /out:$OutputExe /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll launcher\MDROIDStart.cs
if($LASTEXITCODE){throw 'Erro no compilador'}
if(!(Test-Path Windows/node.exe)){Copy-Item (Get-Command node.exe).Source Windows/node.exe}
$bundle=Join-Path (Get-Location) 'Windows/Recovery.zip'
$archive=[IO.Compression.ZipArchive]::new([IO.File]::Create($bundle),[IO.Compression.ZipArchiveMode]::Create)
try{
 foreach($f in @('Windows/node.exe','package.json','public/main.css','public/main.js')+(Get-ChildItem src/*.mjs | ForEach-Object {'src/'+$_.Name})){
 [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path (Get-Location) $f),$f,[IO.Compression.CompressionLevel]::Fastest) | Out-Null
 }
}finally{$archive.Dispose()}

