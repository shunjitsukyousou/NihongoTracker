@echo off
setlocal
title Build the NihongoTracker installer
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo The build needs Node.js, and it is not installed.
  choice /c YN /m "Install Node.js LTS now with winget"
  if errorlevel 2 goto manual
  winget install --exact --id OpenJS.NodeJS.LTS
  set "PATH=%ProgramFiles%\nodejs;%PATH%"
)
where node >nul 2>nul
if errorlevel 1 goto manual

where cargo >nul 2>nul
if errorlevel 1 (
  echo The build needs Rust, and it is not installed.
  choice /c YN /m "Install Rust now with winget"
  if errorlevel 2 goto manual
  winget install --exact --id Rustlang.Rustup
  set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
)
where cargo >nul 2>nul
if errorlevel 1 goto manual

cd Frontend
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
cd ..\App
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
call npx tauri build
if errorlevel 1 goto failed
start "" "target\release\bundle\nsis"
exit /b 0

:manual
echo Install Node.js LTS from https://nodejs.org and Rust from https://rustup.rs, then open this file again.
echo The Rust installer also offers the Visual Studio C++ build tools. Rust needs them on Windows.
pause
exit /b 1

:failed
echo The installer was not built. The messages above show the cause.
pause
exit /b 1
