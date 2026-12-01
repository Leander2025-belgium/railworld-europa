@echo off
REM Start de game lokaal (Windows). Vereist Node.js 18+ of Python 3.
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8080/
  node server.mjs 8080
) else (
  start "" http://localhost:8080/
  python -m http.server 8080 --bind 127.0.0.1
)
