# Buildrich Scaffolding Rental System — DevOps & Deployment Guide

## 1. Overview & Infrastructure Architecture

The system is configured for containerized deployment using Docker and Docker Compose. It can be hosted on any Linux Virtual Private Server (VPS), including **Hostinger VPS**, DigitalOcean, AWS EC2, or local on-premise servers.

```
 Internet (Port 80 / 443)
           │
           ▼
 ┌──────────────────────────────────────────────────────────────┐
 │               Hostinger VPS / Linux Server                   │
 │                                                              │
 │  ┌────────────────────────────────────────────────────────┐  │
 │  │              Nginx Reverse Proxy & SSL                 │  │
 │  └───────────────┬────────────────────────┬───────────────┘  │
 │                  │                        │                  │
 │                  ▼                        ▼                  │
 │       ┌──────────────────────┐  ┌───────────────────────┐    │
 │       │     web container    │  │     api container     │    │
 │       │      (React SPA)     │  │  (Node.js 22 Express) │    │
 │       │       Port 80        │  │       Port 4000       │    │
 │       └──────────────────────┘  └───────────┬───────────┘    │
 │                                             │                │
 │                         ┌───────────────────┴──────────┐     │
 │                         ▼                              ▼     │
 │              ┌─────────────────────┐        ┌──────────────┐ │
 │              │  postgres container │        │  redis:7     │ │
 │              │   PostgreSQL 17     │        │   BullMQ     │ │
 │              │     Port 5432       │        │  Port 6379   │ │
 │              └─────────────────────┘        └──────────────┘ │
 └──────────────────────────────────────────────────────────────┘
```

---

## 2. Prerequisites

Before installing the application on a target VPS:
1. **Operating System**: Ubuntu 22.04 LTS / 24.04 LTS or Debian 12.
2. **Hardware Recommendations**:
   - Minimum: 2 vCPU, 4 GB RAM, 40 GB SSD.
   - Recommended: 4 vCPU, 8 GB RAM, 80 GB SSD (Hostinger KVM 4 or higher).
3. **Software Installed**:
   - Docker Engine (v26+) & Docker Compose Plugin (v2+).
   - Git.
   - OpenSSL (for SSL certificates).

---

## 3. Production Deployment Steps

### Step 1: Clone the Repository
```bash
git clone <your-repository-url> /opt/rental-scaffolding
cd /opt/rental-scaffolding
```

### Step 2: Configure Environment Variables
Copy the production environment template:
```bash
cp .env.example .env
```
Edit `.env` and configure strong production secrets:
```bash
# General
NODE_ENV=production
PORT=4000

# PostgreSQL Production Credentials
POSTGRES_USER=buildrich_admin
POSTGRES_PASSWORD=UseAStrongRandomPassword123!
POSTGRES_DB=buildrich_rental_prod
DATABASE_URL=postgresql://buildrich_admin:UseAStrongRandomPassword123!@postgres:5432/buildrich_rental_prod?schema=public

# Redis Connection
REDIS_HOST=redis
REDIS_PORT=6379

# JWT Authentication
JWT_SECRET=super_secret_jwt_key_change_in_production_min_32_chars!
JWT_EXPIRES_IN=7d

# Company Info
DEFAULT_TIMEZONE=Asia/Kolkata
```

### Step 3: Build and Launch Containers
```bash
docker compose up -d --build
```
Verify all 4 services are healthy:
```bash
docker compose ps
```

### Step 4: Run Database Migrations & Seed Initial Data
```bash
docker compose exec api npx prisma migrate deploy
docker compose exec api npx tsx prisma/seed.ts
```
*This populates the 3 companies (`Buildrich Scaffolding`, `BCEPL`, `BHS`), 4 standard user accounts, 57 scaffolding materials with starting stock, and document policies.*

---

## 4. Domain & SSL Setup (Nginx + Certbot)

To bind your domain (e.g., `rental.buildrich.in`) with free Let's Encrypt SSL:

1. Install Certbot on the host:
   ```bash
   sudo apt update
   sudo apt install -y certbot python3-certbot-nginx
   ```
2. Configure Nginx on the host (`/etc/nginx/sites-available/rental.buildrich.in`):
   ```nginx
   server {
       server_name rental.buildrich.in;

       location / {
           proxy_pass http://127.0.0.1:80;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }

       location /api/ {
           proxy_pass http://127.0.0.1:4000/;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```
3. Issue SSL certificate:
   ```bash
   sudo certbot --nginx -d rental.buildrich.in
   ```

---

## 5. Automated Backup & Disaster Recovery

The project includes pre-configured backup and restore scripts in `infra/scripts/`.

### 5.1 Automated Daily Database Backups
Set up a daily cron job to dump the database and purge archives older than 30 days:
```bash
sudo crontab -e
```
Add the following entry (runs daily at 02:00 AM IST):
```cron
0 2 * * * /bin/bash /opt/rental-scaffolding/infra/scripts/backup.sh >> /var/log/rental_backup.log 2>&1
```

### 5.2 Backup Script Contents (`infra/scripts/backup.sh`)
```bash
#!/bin/bash
BACKUP_DIR="/opt/backups/postgres"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="buildrich_db_${TIMESTAMP}.sql.gz"

mkdir -p ${BACKUP_DIR}
docker compose -f /opt/rental-scaffolding/docker-compose.yml exec -T postgres pg_dump -U buildrich_admin buildrich_rental_prod | gzip > "${BACKUP_DIR}/${FILENAME}"

# Delete backups older than 30 days
find ${BACKUP_DIR} -type f -name "*.sql.gz" -mtime +30 -delete
echo "[$(date)] Backup completed: ${FILENAME}"
```

### 5.3 Database Restoration Procedure
In case of server failure or data migration:
```bash
# 1. Unpack and restore sql dump
gunzip -c /opt/backups/postgres/buildrich_db_<TIMESTAMP>.sql.gz | \
  docker compose exec -T postgres psql -U buildrich_admin -d buildrich_rental_prod
```

---

## 6. Monitoring, Logs & Health Checks

- **Check API Logs**:
  ```bash
  docker compose logs -f api
  ```
- **Check Database Logs**:
  ```bash
  docker compose logs -f postgres
  ```
- **Check Frontend Server Logs**:
  ```bash
  docker compose logs -f web
  ```
- **Application Health Check Endpoint**:
  ```bash
  curl http://localhost:4000/api/health
  # Response: {"status":"ok","database":"connected","timestamp":"..."}
  ```

