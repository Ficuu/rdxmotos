#!/bin/sh
# Copia de seguridad de la base y de las imágenes subidas.
# Uso (desde la carpeta del proyecto): deploy/backup.sh [carpeta-destino]
# Guarda rdx-<fecha>.dump (formato custom de pg_dump) y uploads-<fecha>.tar.gz, y borra los de más de RETENTION_DAYS días.
set -eu

COMPOSE="docker compose -f docker-compose.prod.yml"
DEST="${1:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"

mkdir -p "$DEST"
umask 077

$COMPOSE exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DEST/rdx-$STAMP.dump.tmp"
mv "$DEST/rdx-$STAMP.dump.tmp" "$DEST/rdx-$STAMP.dump"

$COMPOSE exec -T app tar -C /app/uploads -czf - . > "$DEST/uploads-$STAMP.tar.gz.tmp"
mv "$DEST/uploads-$STAMP.tar.gz.tmp" "$DEST/uploads-$STAMP.tar.gz"

find "$DEST" -maxdepth 1 -type f \( -name 'rdx-*.dump' -o -name 'uploads-*.tar.gz' \) -mtime +"$RETENTION_DAYS" -delete

echo "Backup listo: $DEST/rdx-$STAMP.dump y $DEST/uploads-$STAMP.tar.gz"
