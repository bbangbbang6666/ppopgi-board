@echo off
chcp 65001 >nul
title PPOPGI BOARD SERVER
cd /d "%~dp0"

set "NODE=node"
if exist "%~dp0node\node.exe" set "NODE=%~dp0node\node.exe"

"%NODE%" -v >nul 2>&1
if errorlevel 1 goto nonode

if exist "%~dp0updater.js" "%NODE%" updater.js
start "" http://127.0.0.1:7777/
"%NODE%" server.js
pause
exit /b

:nonode
echo.
type "%~dp0node\missing.txt"
echo.
pause
