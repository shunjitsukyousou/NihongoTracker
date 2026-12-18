@echo off
rem Opens setup-repo.ps1, which puts this folder on GitHub and adds the release secrets.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-repo.ps1"
pause
