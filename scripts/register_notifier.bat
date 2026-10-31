@echo off
setlocal
echo ============================================================
echo   Deniz Background Update Notifier Installer
echo ============================================================
echo.

set "TARGET_DIR=%LOCALAPPDATA%\Deniz\notifier"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"
copy /Y "%~dp0DenizUpdateNotifier.ps1" "%TARGET_DIR%\DenizUpdateNotifier.ps1" >nul

echo Registering background task in Windows Task Scheduler...
schtasks /create /tn "DenizUpdateNotifier" /tr "powershell.exe -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%TARGET_DIR%\DenizUpdateNotifier.ps1\"" /sc HOURLY /mo 4 /f >nul 2>&1

if %ERRORLEVEL% EQU 0 (
    echo [OK] Background update alerts registered successfully!
    echo Windows will check for updates every 4 hours and notify you via Action Center.
) else (
    echo [!] Could not register task automatically. You can run this as Administrator.
)

echo.
pause
