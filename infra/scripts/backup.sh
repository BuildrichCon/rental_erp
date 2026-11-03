#!/usr/bin/env bash
set -e

BACKUP_DIR="./backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="$BACKUP_DIR/buildrich_db_$TIMESTAMP.sql.gz"

mkdir -p "$BACKUP_DIR"

echo "Creating automated database backup: $FILENAME ..."
docker exec buildrich-postgres pg_dump -U postgres buildrich_db | gzip > "$FILENAME"

echo "Backup completed successfully! Size: $(du -h "$FILENAME" | cut -f1)"

# Retain backups for last 30 days
find "$BACKUP_DIR" -type f -name "*.sql.gz" -mtime +30 -delete

