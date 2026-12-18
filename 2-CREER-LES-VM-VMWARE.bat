@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp002-cluster.ps1" -Provider vmware_desktop
echo.
pause
