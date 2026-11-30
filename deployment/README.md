# Buildrich Scaffolding Production Deployment

This directory contains everything required to deploy the complete **Buildrich Scaffolding Rental ERP** to production with automated Docker containers, PostgreSQL, Redis background workers, Nginx reverse proxy, and free Let's Encrypt SSL certificates.

---

## Architecture Overview

```
                      INTERNET
                         │
           ┌─────────────┴─────────────┐
           │                           │
  rental.buildrich.in       apirental.buildrich.in
  (Port 80/443 SSL)         (Port 80/443 SSL)
           │                           │
           └─────────────┬─────────────┘
                         ▼
        ┌───────────────────────────────────┐
        │   buildrich_proxy (Nginx Gate)    │
        └─────────────────┬─────────────────┘
                          │
            ┌─────────────┴─────────────┐
            ▼                           ▼
┌───────────────────────┐   ┌───────────────────────┐
│  buildrich_frontend   │   │   buildrich_backend   │
│  (React 19 SPA)       │   │  (Express Node.js)    │
└───────────────────────┘   └───────────┬───────────┘
                                        │
                         ┌──────────────┴──────────────┐
                         ▼                             ▼
              ┌─────────────────────┐       ┌─────────────────────┐
              │ buildrich_postgres  │       │   buildrich_redis   │
              │  (PostgreSQL 16)    │       │ (BullMQ Background) │
              └─────────────────────┘       └─────────────────────┘
```

---

## Domains Configured

- **Frontend Application**: `https://rental.buildrich.in`
- **Backend API**: `https://apirental.buildrich.in`
  - Health check: `https://apirental.buildrich.in/health`
  - API Base: `https://apirental.buildrich.in/api/v1`

---

## Prerequisites on Production Server (Ubuntu / Debian / AlmaLinux)

1. **Docker & Docker Compose** installed:
   ```bash
   curl -fsSL https://get.docker.com -o get-docker.sh
   sh get-docker.sh
   apt-get install -y docker-compose-plugin
   ```
2. **DNS Records**:
   Point your domain DNS records to your server IP address:
   - `A` record: `rental.buildrich.in` -> `YOUR_SERVER_PUBLIC_IP`
   - `A` record: `apirental.buildrich.in` -> `YOUR_SERVER_PUBLIC_IP`
3. **Firewall Ports Open**:
   - Port `80` (HTTP for Certbot verification & HTTPS redirect)
   - Port `443` (HTTPS for encrypted SSL traffic)

---

## 1-Step Automated Deployment (Recommended)

1. Clone or copy the repository onto your production server:
   ```bash
   cd /var/www/Rental_Scoffoldoing/deployment
   ```

2. Make the deployment script executable:
   ```bash
   chmod +x deploy.sh
   ```

3. Run the automated script:
   ```bash
   ./deploy.sh
   ```

The script will automatically:
- Create `.env` from `.env.example`
- Start PostgreSQL, Redis, Backend, and Frontend containers
- Launch Nginx in HTTP validation mode
- Obtain SSL certificates from Let's Encrypt for `rental.buildrich.in` and `apirental.buildrich.in`
- Switch Nginx to secure HTTPS with TLS 1.2/1.3 and security headers
- Run Prisma database migrations and seed default ERP data

---

## Manual Step-by-Step Deployment (Alternative)

If you prefer to run each command step-by-step:

### Step 1: Prepare Environment Variables
```bash
cp .env.example .env
nano .env  # Update passwords and JWT secret
```

### Step 2: Build & Start Containers
```bash
docker compose up -d --build
```

### Step 3: Run Database Migrations & Seeds
```bash
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npx prisma db seed
```

### Step 4: Check Logs & Status
```bash
docker compose ps
docker compose logs -f backend
docker compose logs -f nginx
```

---

## SSL Renewal (Automatic via Cron)

To automatically renew Let's Encrypt certificates every 60 days, add this cron job:

```bash
crontab -e
```
Add line:
```cron
0 3 1 * * cd /var/www/Rental_Scoffoldoing/deployment && docker compose run --rm certbot renew && docker compose restart nginx
```

---

## Maintenance & Common Commands

- **Restart all services**:
  ```bash
  docker compose restart
  ```
- **View backend live logs**:
  ```bash
  docker compose logs -f backend
  ```
- **Update with latest git code**:
  ```bash
  git pull origin main
  docker compose up -d --build
  ```
- **Backup PostgreSQL database**:
  ```bash
  docker compose exec -t postgres pg_dumpall -c -U buildrich_user > buildrich_backup_$(date +%F).sql
  ```
- **Restore PostgreSQL database**:
  ```bash
  cat buildrich_backup.sql | docker compose exec -T postgres psql -U buildrich_user -d buildrich_db
  ```
