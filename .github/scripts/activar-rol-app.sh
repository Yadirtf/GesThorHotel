#!/usr/bin/env bash
# Pasa la API al rol gesthor_app (ADR-0005), una sola vez y sin que la clave salga del runner:
#   1. si DATABASE_URL de Render ya usa gesthor_app, no hace nada;
#   2. genera una clave aleatoria, habilita LOGIN en Neon con el rol dueño y prueba la conexión por el pooler;
#   3. solo si la prueba pasa, cambia DATABASE_URL en Render (el paso siguiente redespliega con ella).
# Ante cualquier duda deja Render como estaba y avisa: nunca tumba la API.
# Entradas: NEON_URL (URL directa del dueño), RENDER_API_KEY, SERVICIO.
set -euo pipefail

api() { curl --fail --silent --show-error --max-time 30 -H "Authorization: Bearer $RENDER_API_KEY" -H 'Accept: application/json' "$@"; }
aviso() { echo "::warning::$1"; exit 0; }

actual=$(api "https://api.render.com/v1/services/$SERVICIO/env-vars?limit=100" |
  jq -r '.[] | .envVar | select(.key == "DATABASE_URL") | .value') || aviso 'No se pudo leer DATABASE_URL de Render.'
[ -n "$actual" ] || aviso 'Render no tiene DATABASE_URL; no se activó gesthor_app.'
echo "::add-mask::$actual"

usuario=$(python3 -c 'import sys, urllib.parse as u; print(u.urlsplit(sys.argv[1]).username or "")' "$actual")
if [ "$usuario" = 'gesthor_app' ]; then
  echo 'La API ya usa gesthor_app.'
  exit 0
fi

clave=$(openssl rand -hex 32)
echo "::add-mask::$clave"
nueva=$(python3 - "$actual" "$clave" <<'PY'
import sys, urllib.parse as u
partes = u.urlsplit(sys.argv[1])
host = partes.hostname + (f':{partes.port}' if partes.port else '')
print(u.urlunsplit(partes._replace(netloc=f'gesthor_app:{u.quote(sys.argv[2], safe="")}@{host}')))
PY
)
echo "::add-mask::$nueva"

# La clave va por variable de psql, no en la línea de comandos.
psql "$NEON_URL" -v ON_ERROR_STOP=1 -v clave="$clave" -q <<'SQL'
ALTER ROLE gesthor_app LOGIN PASSWORD :'clave';
SQL

for intento in $(seq 1 10); do
  quien=$(psql "$nueva" -tAc 'SELECT current_user' 2>/dev/null || true)
  [ "$quien" = 'gesthor_app' ] && break
  sleep 3
done
[ "$quien" = 'gesthor_app' ] || aviso 'gesthor_app no pudo conectarse por el pooler; Render sigue con el rol anterior.'

jq -n --arg valor "$nueva" '{value: $valor}' |
  api -X PUT -H 'Content-Type: application/json' --data @- \
    "https://api.render.com/v1/services/$SERVICIO/env-vars/DATABASE_URL" >/dev/null
echo 'DATABASE_URL de Render ahora usa gesthor_app; el despliegue siguiente la toma.'
