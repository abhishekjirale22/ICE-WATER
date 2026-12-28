@echo off
title ICE WATER link for friends
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo This needs Cloudflare's free cloudflared tool, which is not installed.
  echo Open a terminal and run:   winget install Cloudflare.cloudflared
  echo Then double-click this file again.
  pause
  exit /b 1
)
echo Start start-windows.bat first and keep it open.
echo Look below for an address ending in trycloudflare.com and send it to your friends.
echo Anyone with that address can join. It changes each time you run this file.
echo.
cloudflared tunnel --url http://localhost:3000
pause
