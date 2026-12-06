#!/bin/sh
# Restaura una copia hecha con deploy/backup.sh. REEMPLAZA los datos actuales.
# Uso (desde la carpeta del proyecto): deploy/restore.sh <archivo.dump> [uploads.tar.gz]
set -eu

COMPOSE="docker compose -f docker-compose.prod.yml"
DUMP="${1:?Indicá el archivo .dump}"
UPLOADS="${2:-}"

printf 'Se van a reemplazar la base%s. Escribí "restaurar" para seguir: ' "${UPLOADS:+ y las imágenes}"
read -r answer
[ "$answer" = "restaurar" ] || { echo "Cancelado."; exit 1; }

$COMPOSE stop app
$COMPOSE exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < "$DUMP"

if [ -n "$UPLOADS" ]; then
  $COMPOSE run --rm -T --no-deps --entrypoint sh app \
    -c 'find /app/uploads -mindepth 1 -delete && tar -C /app/uploads -xzf -' < "$UPLOADS"
fi

$COMPOSE start app
echo "Restauración lista."
