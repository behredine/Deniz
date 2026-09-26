@echo off
setlocal EnableExtensions

rem Deniz desktop launcher — runs the packaged standalone app (skips the browser).
set "APP_DIR=%~dp0"
set "EXE=%APP_DIR%src-tauri\target\release\deniz.exe"

if not exist "%EXE%" (
  echo Deniz desktop build not found.
  echo Build it once with:  npm run desktop:build
  echo (installer: src-tauri\target\release\bundle\nsis\Deniz_*_x64-setup.exe)
  goto done
)

start "" "%EXE%"

:done
endlocal