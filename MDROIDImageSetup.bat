@echo off
echo Requer Git, uv e internet. Confira a licenca CreativeML Open RAIL-M antes de baixar SD 1.5
echo https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5
choice /M "Instalar ComfyUI, SD 1.5 e U2NetP"
if errorlevel 2 exit /b
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Windows\install-image.ps1"
if errorlevel 1 pause