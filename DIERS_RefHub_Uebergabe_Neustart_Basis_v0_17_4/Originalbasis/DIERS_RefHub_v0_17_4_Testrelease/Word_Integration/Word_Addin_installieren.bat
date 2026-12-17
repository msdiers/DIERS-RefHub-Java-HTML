@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Addin\Install_RefHubWord.ps1" -Action Install
if errorlevel 1 echo FEHLER: Installation nicht abgeschlossen. Bitte Ausgabe sichern.
pause
