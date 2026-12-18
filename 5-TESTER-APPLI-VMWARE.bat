@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp005-test.ps1" -Provider vmware_desktop
echo.
pause
