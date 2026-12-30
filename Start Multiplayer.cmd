@echo off
setlocal
title Apex Afterdark Multiplayer Host
set "APEX_NODE=node.exe"
where node.exe >nul 2>nul
if not errorlevel 1 goto launch
if exist "%ProgramFiles%\nodejs\node.exe" goto installed
if exist "%ProgramFiles(x86)%\nodejs\node.exe" goto installedx86
goto neednode

:installed
set "APEX_NODE=%ProgramFiles%\nodejs\node.exe"
goto launch

:installedx86
set "APEX_NODE=%ProgramFiles(x86)%\nodejs\node.exe"

:launch
"%APEX_NODE%" -e "process.exit(Math.min(Number(process.versions.node.split('.')[0]), 20) === 20 ? 0 : 1)" >nul 2>nul
if errorlevel 1 goto neednode
"%APEX_NODE%" "%~dp0launch.mjs"
set "APEX_EXIT=%errorlevel%"
if not "%APEX_EXIT%"=="0" pause
exit /b %APEX_EXIT%

:neednode
echo The host needs Node.js 20 or newer.
echo Download it from: https://nodejs.org/en/download
pause
exit /b 1
