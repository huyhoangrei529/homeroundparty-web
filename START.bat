@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required. Install it from https://nodejs.org/ and run START.bat again.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0])>=20?0:1)"
if errorlevel 1 (
  echo Node.js 20 or newer is required. Current version:
  node --version
  pause
  exit /b 1
)
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 (
  echo eParty is already running at http://localhost:3000
  start "" http://localhost:3000
  exit /b 0
)
node -e "require.resolve('socket.io'); require.resolve('google-auth-library')" >nul 2>nul
if errorlevel 1 (
  echo Installing project dependencies...
  call npm install
  if errorlevel 1 (
    echo Dependency installation failed.
    pause
    exit /b 1
  )
)
if exist .env (
  start "eParty server" /min cmd /c "node --env-file=.env server.js"
) else (
  start "eParty server" /min cmd /c "node server.js"
)
for /l %%i in (1,1,12) do (
  powershell -NoProfile -Command "try { Invoke-RestMethod -Uri http://localhost:3000/api/health -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }"
  if not errorlevel 1 goto ready
  timeout /t 1 /nobreak >nul
)
echo The server did not start. Check Node.js and port 3000, then retry.
pause
exit /b 1
:ready
start "" http://localhost:3000
exit /b 0
