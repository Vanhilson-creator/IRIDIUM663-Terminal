@echo off
title Stop IRIDIUM663 Quant Lab
echo Stopping the IRIDIUM663 server on port 3000 ...

set FOUND=0
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3000" ^| findstr "LISTENING"') do (
    taskkill /PID %%p /F /T >nul 2>&1
    set FOUND=1
)

if "%FOUND%"=="1" (
    echo Server stopped.
) else (
    echo Nothing was listening on port 3000. The server is not running.
)
timeout /t 3 >nul
