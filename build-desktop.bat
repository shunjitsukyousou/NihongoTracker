@echo off
setlocal
title Build the NihongoTracker installer
cd /d "%~dp0"

where node >nul 2>nul
if not errorlevel 1 goto run

echo The build needs Node.js, and it is not installed.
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
cd Desktop
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
call npm run package
if errorlevel 1 goto failed
start "" release
exit /b 0

:failed
echo The installer was not built. The messages above show the cause.
pause
exit /b 1
