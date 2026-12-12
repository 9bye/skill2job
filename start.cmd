@echo off
pushd "%~dp0" || exit /b 1
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 or newer from https://nodejs.org/ and run this file again.
  pause
  popd
  exit /b 1
)
node -e "if (Number(process.versions.node.split('.')[0]) < 24) process.exit(1)"
if errorlevel 1 (
  echo This app requires Node.js 24 or newer.
  pause
  popd
  exit /b 1
)
echo Open http://127.0.0.1:3000 in your browser when Skill2Job is ready.
node server.mjs
set "SKILL2JOB_EXIT=%ERRORLEVEL%"
popd
if not "%SKILL2JOB_EXIT%"=="0" pause
exit /b %SKILL2JOB_EXIT%
