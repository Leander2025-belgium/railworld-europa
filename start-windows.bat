@echo off
REM Start RailWorld Europe lokaal (Windows). Vereist Node.js 18+ of Python 3.
cd /d "%~dp0"
set PORT=8080
where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:%PORT%/
  node server.mjs %PORT%
) else (
  echo Node.js niet gevonden - Python-fallback ^(geen Control Center^)
  start "" http://localhost:%PORT%/
  python -m http.server %PORT% --bind 127.0.0.1
)
pause
