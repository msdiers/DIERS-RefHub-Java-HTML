@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (set "PY=python") else (set "PY=py -3")
if "%~1"=="" (
 echo Usage: Teamserver_starten.bat --db C:\RefHubPilot\team.sqlite3 serve --bind 127.0.0.1
 echo For LAN see PILOT_v0_17_4.md
 pause
 exit /b 1
)
%PY% -u refhub_team.py %*
pause
