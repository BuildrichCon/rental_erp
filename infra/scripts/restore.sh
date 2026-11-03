#!/usr/bin/env bash
set -e

if [ -z "$1" ]; then
  echo "Usage: ./restore.sh <path-to-backup.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Error: Backup file '$BACKUP_FILE' not found!"
  exit 1
fi

echo "WARNING: Restoring will overwrite existing data in 'buildrich_db'!"
read -p "Are you sure you want to proceed? (y/N): " confirm

if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
  echo "Restore aborted."
  exit 0
fi

echo "Restoring database from $BACKUP_FILE ..."
gunzip -c "$BACKUP_FILE" | docker exec -i buildrich-postgres psql -U postgres -d buildrich_db

echo "Database restoration completed successfully!"

