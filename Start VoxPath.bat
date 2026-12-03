@echo off
setlocal
title VoxPath
cd /d "%~dp0"

echo ============================================
echo   VoxPath - AI English Speaking Coach
echo   Close this window to stop the app.
echo ============================================
echo.

set "PORT=8787"
if defined API_PORT set "PORT=%API_PORT%"
set "URL=http://localhost:%PORT%"

REM --- 1. Node.js 22.13+ is required ---
where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js not found. Install Node.js 22.13 or newer from https://nodejs.org
  goto :fail
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 (
  for /f %%v in ('node -v') do echo [X] Node.js %%v is too old. VoxPath needs 22.13 or newer.
  goto :fail
)

REM --- 2. Already running? Just open the browser ---
powershell -NoProfile -Command "try{Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:%PORT%/api/health'|Out-Null;exit 0}catch{exit 1}" >nul 2>nul
if not errorlevel 1 (
  echo VoxPath is already running. Opening %URL% ...
  start "" "%URL%"
  timeout /t 3 >nul
  exit /b 0
)

REM --- 3. Settings file ---
if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  echo [!] Created .env from .env.example.
  echo     Put your Gemini key in GEMINI_API_KEY to enable AI feedback.
  echo     Without a key the app runs in demo mode.
  echo.
)

REM --- 4. Install dependencies (first run, or after package.json changes) ---
set "NEED_INSTALL="
if not exist "node_modules" set "NEED_INSTALL=1"
if exist "node_modules" powershell -NoProfile -Command "if((Get-Item package-lock.json).LastWriteTime -gt (Get-Item node_modules).LastWriteTime){exit 1}" || set "NEED_INSTALL=1"
if defined NEED_INSTALL (
  echo Installing dependencies, first run takes a minute...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto :fail
  echo.
)

REM --- 5. Build the web app if missing or older than the source ---
set "NEED_BUILD="
if not exist "dist\index.html" set "NEED_BUILD=1"
if not defined NEED_BUILD powershell -NoProfile -Command "$b=(Get-Item dist\index.html).LastWriteTime; if(Get-ChildItem src,shared,index.html,vite.config.ts -Recurse -File | Where-Object {$_.LastWriteTime -gt $b} | Select-Object -First 1){exit 1}" || set "NEED_BUILD=1"
if defined NEED_BUILD (
  echo Building the app...
  call npm run build
  if errorlevel 1 goto :fail
  echo.
)

REM --- 6. Open the browser once the server answers, then run the server here ---
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 60;$i++){try{Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:%PORT%/api/health'|Out-Null;Start-Process '%URL%';break}catch{Start-Sleep -Milliseconds 500}}"
echo Starting VoxPath on %URL% ...
echo.
call npm start
echo.
echo VoxPath stopped.
pause
exit /b 0

:fail
echo.
echo Startup failed. See the messages above.
pause
exit /b 1
