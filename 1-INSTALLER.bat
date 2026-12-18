@echo off
net session >nul 2>&1 || (powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs" & exit /b)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Transcript -Path '%~dp0install.log' -Force; & '%~dp001-installer.ps1'; Stop-Transcript"
echo.
pause
