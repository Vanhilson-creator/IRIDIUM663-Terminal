@echo off
title IRIDIUM663 Quant Lab Terminal
color 06
echo.
echo  Starting IRIDIUM663 Quant Lab at http://localhost:3000 ...
echo  Keep this window open while trading or analyzing. Press Ctrl+C to stop.
echo.

if not exist "node_modules" (
    echo First run detected - running installer...
    call install-and-start-windows.bat
    exit /b
)

if not exist "dist" (
    echo Building terminal UI...
    call npm run build
)

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
set NODE_ENV=production
call npx tsx server.ts
pause
