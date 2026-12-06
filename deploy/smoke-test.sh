#!/bin/sh
# Verificación rápida después de desplegar.
# Uso: deploy/smoke-test.sh https://tienda.ejemplo.com   (INSECURE=1 para certificados locales)
set -eu

BASE="${1:?Indicá la URL pública, por ejemplo https://tienda.ejemplo.com}"
HOST="$(echo "$BASE" | sed -E 's#^https?://##; s#/.*$##')"
CURL="curl -s --max-time 20 ${INSECURE:+-k}"
fails=0

check() {
  if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FALLA $1 (esperado $3, obtenido $2)"; fails=$((fails + 1)); fi
}

check "health" "$($CURL "$BASE/api/health")" '{"ok":true}'
check "home responde" "$($CURL -o /dev/null -w '%{http_code}' "$BASE/")" 200
check "http redirige a https" "$($CURL -o /dev/null -w '%{redirect_url}' "http://$HOST/")" "https://$HOST/"
check "HSTS" "$($CURL -o /dev/null -D - "$BASE/" | tr -d '\r' | grep -i '^strict-transport-security:' | cut -d' ' -f2)" "max-age=31536000"
check "sin cabecera Server" "$($CURL -o /dev/null -D - "$BASE/" | grep -ci '^server:' || true)" 0
check "límite de 1 MB fuera del panel" "$(head -c 2000000 /dev/zero | $CURL -o /dev/null -w '%{http_code}' -X POST --data-binary @- "$BASE/")" 413
check "panel sin sesión va al login" "$($CURL -o /dev/null -w '%{redirect_url}' "$BASE/admin")" "$BASE/admin/login?next=%2Fadmin"

if [ "$fails" -gt 0 ]; then echo "$fails verificaciones fallaron."; exit 1; fi
echo "Todo ok."
