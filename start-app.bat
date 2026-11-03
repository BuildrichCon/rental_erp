@echo off
title Buildrich Scaffolding System Launcher
color 0B

echo ========================================================
echo   Starting Buildrich Scaffolding Rental ERP System
echo ========================================================
echo.

:: 1. Start Database in a dedicated window
echo [1/3] Starting Database Server on port 5433...
start "Buildrich Database (Port 5433)" cmd /c "d:\Rental_Scoffoldoing\start-db.bat"

:: Give Postgres 3 seconds to spin up
timeout /t 3 /nobreak >nul

:: 2. Start Backend API in a dedicated window
echo [2/3] Starting Backend API on http://localhost:4000...
start "Buildrich Backend API" cmd /k "cd /d d:\Rental_Scoffoldoing\backend && npm run dev"

:: Give Backend 2 seconds to bind port
timeout /t 2 /nobreak >nul

:: 3. Start Frontend Web in a dedicated window
echo [3/3] Starting Frontend Web App on http://localhost:5173...
start "Buildrich Frontend Web" cmd /k "cd /d d:\Rental_Scoffoldoing\frontend && npm run dev"

echo.
echo ========================================================
echo   All 3 services are running!
echo   - Database:  127.0.0.1:5433
echo   - Backend:   http://localhost:4000
echo   - Frontend:  http://localhost:5173 (or :3000)
echo ========================================================
echo.
echo You can minimize these windows, but do not close them.
pause
