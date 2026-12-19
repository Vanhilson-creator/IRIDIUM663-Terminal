@echo off
title IRIDIUM663 Quant Lab - Installer ^& Launcher
color 06
echo.
echo  =========================================================
echo    IRIDIUM663 QUANT LAB - WINDOWS INSTALLER ^& LAUNCHER
echo  =========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed on this PC.
    echo Please download and install Node.js LTS from: https://nodejs.org/
    echo After installing Node.js, double-click this script again.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODEVER=%%v
echo [OK] Found Node.js %NODEVER%
node -e "process.exit(parseInt(process.versions.node)>=20?0:1)"
if %errorlevel% neq 0 (
    echo [ERROR] Node.js 20 or newer is required. Install the current LTS from https://nodejs.org/
    pause
    exit /b 1
)

if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo [OK] Created .env configuration file from .env.example
    )
)

echo.
echo [1/3] Installing required packages (this may take 1-2 minutes)...
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
)

echo.
echo [2/3] Building production terminal bundle...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] Production build failed.
    pause
    exit /b 1
)

echo.
echo [3/3] Starting IRIDIUM663 Quant Lab server on http://localhost:3000 ...
echo Keep this window open while using the terminal. Press Ctrl+C to stop.
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
set NODE_ENV=production
call npx tsx server.ts
pause
