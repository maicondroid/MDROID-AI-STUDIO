@echo off
cd /d "%~dp0.."
if exist "Windows\node.exe" (
 "Windows\node.exe" src\server.mjs
) else (
 node src\server.mjs
)
if errorlevel 1 pause
