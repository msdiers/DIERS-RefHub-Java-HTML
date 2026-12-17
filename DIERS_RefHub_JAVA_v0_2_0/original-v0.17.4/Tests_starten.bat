@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 -m unittest discover -s tests -v
) else (
  python -m unittest discover -s tests -v
)
echo.
where node >nul 2>nul
if %errorlevel%==0 (
  echo JavaScript-Tests:
  for %%F in (tests\*.js) do node "%%F"
) else (
  echo JavaScript-Tests uebersprungen: Node.js ist nicht installiert.
)
pause
