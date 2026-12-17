@echo off
setlocal
title NihongoTracker
cd /d "%~dp0"

where node >nul 2>nul
if not errorlevel 1 goto run

echo NihongoTracker needs Node.js, and it is not installed.
choice /c YN /m "Install Node.js LTS now with winget"
if errorlevel 2 goto manual
winget install --exact --id OpenJS.NodeJS.LTS
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if not errorlevel 1 goto run

:manual
echo Install Node.js LTS from https://nodejs.org and then open this file again.
pause
exit /b 1

:run
node setup\start.mjs
if errorlevel 1 pause
