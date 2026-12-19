$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
function Invoke-ImageSetupStep($program, [string[]]$options){
 & $program @options
 if($LASTEXITCODE){throw "Falha ao executar $program"}
}
function Get-ImageWeight($url,$file,$hash){
 if(Test-Path -LiteralPath $file){return}
 Invoke-ImageSetupStep curl.exe @('-fL','--retry','2',$url,'-o',"$file.part")
 if((Get-FileHash -LiteralPath "$file.part").Hash -ne $hash){throw "Arquivo inesperado em $file.part"}
 Rename-Item -LiteralPath "$file.part" -NewName (Split-Path $file -Leaf)
}
New-Item -ItemType Directory -Force Engines/Image,Models/Image | Out-Null
if(!(Test-Path Engines/Image/ComfyUI)){
 Invoke-ImageSetupStep git @('clone','--no-checkout','--filter=blob:none','https://github.com/Comfy-Org/ComfyUI.git','Engines/Image/ComfyUI')
 Invoke-ImageSetupStep git @('-C','Engines/Image/ComfyUI','checkout','677c36e228969ff3bb537731f0bda10aad67c355')
}
Invoke-ImageSetupStep uv @('python','install','3.12.13','--install-dir','Engines/Image/runtime','--no-bin')
$py='Engines/Image/runtime/cpython-3.12.13-windows-x86_64-none/python.exe'
Invoke-ImageSetupStep uv @('pip','install','--python',$py,'--break-system-packages','torch==2.16.0+cpu','torchvision==0.29.2+cpu','torchaudio==2.11.1+cpu','--index-url','https://download.pytorch.org/whl/cpu')
Invoke-ImageSetupStep uv @('pip','install','--python',$py,'--break-system-packages','-r','Engines/Image/ComfyUI/requirements.txt','rembg==2.0.94','onnxruntime')
Get-ImageWeight 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx' 'Engines/Image/u2netp.onnx' '309C8469258DDA742793DCE0EBEA8E6DD393174F89934733ECC8B14C76F4DDD8'
Get-ImageWeight 'https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/main/v1-5-pruned-emaonly.safetensors' 'Models/Image/sd15.safetensors' '6CE0161689B3853ACAA03779EC93EAFE75A02F4CED659BEE03F50797806FA2FA'