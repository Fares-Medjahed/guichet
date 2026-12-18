@echo off
net session >nul 2>&1 || (powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs" & exit /b)
bcdedit /set hypervisorlaunchtype auto && echo Hyper-V reactive. Redemarre le PC.
echo.
pause
