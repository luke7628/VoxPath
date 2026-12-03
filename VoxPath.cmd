@echo off
REM VoxPath launcher: double-click to start. Close this window to stop.
cd /d "%~dp0"
if not exist node_modules call npm install
if not exist dist call npm run build
start "" cmd /c "timeout /t 4 >nul & start http://localhost:8787"
call npm start
