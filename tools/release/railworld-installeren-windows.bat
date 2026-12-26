@echo off
REM RailWorld Europe - dubbelklik om de gedownloade delen samen te voegen, te controleren en uit te pakken.
REM Start railworld-installeren.ps1 (zelfde map) zonder de systeeminstellingen voor PowerShell te wijzigen.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0railworld-installeren.ps1"
if errorlevel 1 pause
