@echo off
setlocal
cd /d "%~dp0"
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 24 LTS from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
node.exe -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22 || (major===22 && minor>=13) ? 0 : 1)"
if errorlevel 1 (
  echo This project needs Node.js 22.13 or newer. Node.js 24 LTS is recommended.
  pause
  exit /b 1
)
node.exe --disable-warning=ExperimentalWarning scripts/start.mjs
if errorlevel 1 pause
endlocal
