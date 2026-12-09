@echo off
cd /d "%~dp0"
if not exist "dist-electron\main.js" (
  echo Building Exodia Arena Helper...
  call npm run build
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
