@echo off
rem Startet Raid Train und öffnet die Einstellungsseite im Browser.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js wurde nicht gefunden. Bitte Node.js 22 oder neuer installieren: https://nodejs.org
  pause
  exit /b 1
)
title Raid Train
node server\index.js
pause
