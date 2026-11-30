@echo off
setlocal
cd /d "%~dp0frontend"

where node >nul 2>&1
if errorlevel 1 (
    echo Instala Node.js 22.12 o posterior y vuelve a ejecutar este archivo.
    pause
    exit /b 1
)

if not exist node_modules\.bin\vite.cmd (
    call npm.cmd ci
    if errorlevel 1 (
        pause
        exit /b 1
    )
)

call npm.cmd run dev -- --open
if errorlevel 1 pause
