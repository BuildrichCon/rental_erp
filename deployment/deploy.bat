@echo off
echo =================================================================
echo    Buildrich Scaffolding - Local / Production Docker Runner
echo =================================================================

if not exist .env (
    echo Creating .env from .env.example...
    copy .env.example .env
)

echo Building and starting all Docker containers...
docker compose up -d --build

echo Checking container status...
docker compose ps

echo All services are spinning up!
pause
