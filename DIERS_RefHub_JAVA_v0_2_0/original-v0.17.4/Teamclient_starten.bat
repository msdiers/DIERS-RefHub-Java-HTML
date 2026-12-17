@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (set "PY=python") else (set "PY=py -3")
if "%~1"=="" (
 echo Usage: Teamclient_starten.bat "C:\RefHubPilot\ClientA"
 pause
 exit /b 1
)
%PY% refhub_team_client.py --profile "%~1"
pause
