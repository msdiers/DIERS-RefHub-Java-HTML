@echo off
cd /d "%~dp0"
echo DIERS RefHub v0.17.1 - Private Bibliothek
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 refhub_local.py
) else (
  where python >nul 2>nul
  if %errorlevel%==0 (
    python refhub_local.py
  ) else (
    echo FEHLER: Python 3 wurde nicht gefunden.
    pause
    exit /b 1
  )
)
if errorlevel 1 (
  echo.
  echo RefHub konnte nicht gestartet werden. Bitte die Fehlermeldung oben beachten.
  pause
)
