@echo off
title Grove Growth Dev Server
echo ========================================================
echo        Starting SDOS Grove Growth Project
echo ========================================================

:: Navigate to the frontend directory
cd frontend

:: Check if node_modules exists, if not run npm install
IF NOT EXIST "node_modules\" (
    echo [INFO] node_modules not found. Installing dependencies...
    call npm install
) ELSE (
    echo [INFO] Dependencies found. Skipping install...
)

:: Check if .env.local exists, if not copy from example
IF NOT EXIST ".env.local" (
    echo [WARNING] .env.local file is missing!
    echo [INFO] Copying .env.example to .env.local...
    copy .env.example .env.local
    echo [ACTION REQUIRED] Please open frontend/.env.local and add your Supabase URL and Anon Key.
    echo Press any key to continue after you have updated the .env.local file, or to start anyway...
    pause
)

:: Start the Next.js dev server
echo [INFO] Starting the development server...
call npm run dev

@REM .\run.bat