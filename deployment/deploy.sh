#!/usr/bin/env bash
set -e

echo "================================================================="
echo "   Buildrich Scaffolding - Automated SSL & Production Deploy    "
echo "================================================================="

# Ensure .env exists
if [ ! -f .env ]; then
    echo "Creating .env from .env.example..."
    cp .env.example .env
    echo "⚠️ Please review the credentials in .env before continuing!"
fi

source .env

EMAIL=${SSL_EMAIL:-admin@buildrich.in}
FRONTEND=${FRONTEND_DOMAIN:-rental.buildrich.in}
BACKEND=${BACKEND_DOMAIN:-apirental.buildrich.in}

echo "1. Checking directory structure..."
mkdir -p nginx certs

echo "2. Temporarily using HTTP initialization Nginx config for Certbot validation..."
cp nginx/nginx-init.conf nginx/nginx-active.conf

# Start services using HTTP config first
docker compose run --rm --entrypoint "" nginx -v || true

echo "3. Starting Postgres, Redis, Backend, Frontend, and Nginx (HTTP mode)..."
# Mount the init configuration temporarily
sed -i.bak 's|./nginx/nginx.conf:/etc/nginx/nginx.conf|./nginx/nginx-init.conf:/etc/nginx/nginx.conf|' docker-compose.yml

docker compose up -d postgres redis backend frontend nginx

echo "4. Waiting 10 seconds for services to become healthy..."
sleep 10

echo "5. Requesting SSL certificate for $FRONTEND and $BACKEND via Let's Encrypt..."
docker compose run --rm certbot certonly --webroot \
    --webroot-path=/var/www/certbot \
    --email "$EMAIL" \
    --agree-tos \
    --no-eff-email \
    -d "$FRONTEND" \
    -d "$BACKEND"

echo "6. Restoring HTTPS production Nginx config..."
mv docker-compose.yml.bak docker-compose.yml

echo "7. Restarting Nginx with active SSL certificates..."
docker compose restart nginx

echo "8. Seeding initial database tables and admin users..."
docker compose exec backend npx prisma db seed || true

echo "================================================================="
echo "✅ DEPLOYMENT COMPLETE!"
echo "• Frontend App: https://$FRONTEND"
echo "• Backend API:  https://$BACKEND"
echo "• Health check: https://$BACKEND/health"
echo "================================================================="
