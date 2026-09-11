@echo off
setlocal EnableExtensions

rem Deniz launcher — starts the app's dev server (if not already running)
rem and opens Deniz in your default browser.
set "APP_DIR=%~dp0"
set "URL=http://localhost:1420"

cd /d "%APP_DIR%"

rem Already running? Just open the browser.
netstat -ano | findstr ":1420 " >nul 2>&1
if not errorlevel 1 goto open

rem Start the dev server in its own minimized window.
start "Deniz dev server" /min cmd /c "npm run dev"

rem Wait up to 60s for the server to come up.
for /l %%i in (1,1,60) do (
  timeout /t 1 /nobreak >nul
  netstat -ano | findstr ":1420 " >nul 2>&1
  if not errorlevel 1 goto open
)

echo Deniz server did not start within 60 seconds. Check the "Deniz dev server" window for errors.
goto done

:open
if defined DENIZ_SKIP_BROWSER (
  echo Deniz is running at %URL%
  goto done
)
start "" "%URL%"

:done
endlocal