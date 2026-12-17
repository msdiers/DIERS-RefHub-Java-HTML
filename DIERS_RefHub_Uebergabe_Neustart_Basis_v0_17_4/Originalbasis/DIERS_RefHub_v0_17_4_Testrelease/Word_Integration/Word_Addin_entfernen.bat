@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Addin\Install_RefHubWord.ps1" -Action Remove
if errorlevel 1 echo FEHLER: Deinstallation nicht abgeschlossen.
pause
