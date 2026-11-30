@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 20 or newer, then run this file again.
  pause
  exit /b 1
)

set "APP_PORT=3000"
call :check_health
if not errorlevel 1 goto open_app

rem If another service owns 3000, use the next local demo port instead.
node -e "const s=require('node:net').connect(3000,'127.0.0.1');s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1));setTimeout(()=>process.exit(1),750)"
if not errorlevel 1 set "APP_PORT=3100"

call :check_health
if not errorlevel 1 goto open_app

echo Starting UdhaarSaathi on port %APP_PORT%...
taskkill /FI "WINDOWTITLE eq UdhaarSaathi server" /T /F >nul 2>&1
timeout /t 1 /nobreak >nul
start "UdhaarSaathi server" /D "%~dp0" cmd /k "set PORT=%APP_PORT%&& node server.js"

for /L %%i in (1,1,20) do (
  timeout /t 1 /nobreak >nul
  call :check_health
  if not errorlevel 1 goto open_app
)

echo UdhaarSaathi did not answer on port %APP_PORT%.
echo Check the UdhaarSaathi server window for its error message.
pause
exit /b 1

:check_health
curl.exe -fsS "http://127.0.0.1:%APP_PORT%/api/health/v2" >nul 2>&1
exit /b %errorlevel%

:open_app
echo Opening UdhaarSaathi at http://127.0.0.1:%APP_PORT%/
start "" "http://127.0.0.1:%APP_PORT%/"
exit /b 0
