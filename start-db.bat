@echo off
title Buildrich PostgreSQL Server (Port 5433)
color 0A

echo ========================================================
echo   Starting Buildrich PostgreSQL Database (Port 5433)
echo ========================================================
echo.

if exist "d:\Rental_Scoffoldoing\.pgdata\postmaster.pid" (
    echo Cleaning up previous lock file...
    del /f /q "d:\Rental_Scoffoldoing\.pgdata\postmaster.pid" 2>nul
)

echo PostgreSQL is starting...
echo Keep this window open while using the application!
echo.

"C:\Program Files\PostgreSQL\18\bin\postgres.exe" -D "d:\Rental_Scoffoldoing\.pgdata"

if %errorlevel% neq 0 (
    echo.
    echo PostgreSQL encountered an error. Press any key to exit.
    pause >nul
)
