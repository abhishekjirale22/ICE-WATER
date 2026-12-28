@echo off
title ICE WATER server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. The download page will open now.
  echo Install the LTS version, then double-click this file again.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 (
  echo Your Node.js is too old. Version 22.13 or newer is needed.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
echo Keep this window open while you play. Closing it stops the game for everyone.
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000/play"
node --disable-warning=ExperimentalWarning server.js
echo.
echo The server has stopped. If it says EADDRINUSE, it is already running in another window.
pause
