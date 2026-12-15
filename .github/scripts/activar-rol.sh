#!/usr/bin/env bash
# Da a un servicio de Render su propio rol de base de datos (ADR-0005), una sola vez y sin que la clave salga
# del runner. ROL=gesthor_app pone DATABASE_URL de la API; ROL=gesthor_worker pone DATABASE_URL_DESPACHADOR
# para la outbox y las colas (ADR-0009); ROL=gesthor_sesion pone DATABASE_URL_SESION, la única conexión que
# emite sesiones (ADR-0012). Pasos:
#   1. si la variable de Render ya usa ese rol, no hace nada;
#   2. genera una clave aleatoria, habilita LOGIN en Neon con el rol dueño y prueba por el pooler que el rol
#      conecta y no se salta RLS. Neon solo acepta la clave en claro (la pasa a su plano de control, que la
#      guarda como SCRAM); un verificador precalculado lo rechaza;
#   3. solo si la prueba pasa, cambia la variable en Render (el paso siguiente redespliega con ella).
# Ante cualquier falla deja Render como estaba y avisa: nunca tumba la API.
# Las URLs y claves viajan por variables de entorno, nunca como argumentos de proceso.
# Entradas: NEON_URL (URL directa del dueño), RENDER_API_KEY, SERVICIO y ROL (gesthor_app por defecto).
set -euo pipefail

aviso() { echo "::warning::$1"; exit 0; }
ROL=${ROL:-gesthor_app}
case "$ROL" in
  gesthor_app) VARIABLE=DATABASE_URL ;;
  gesthor_worker) VARIABLE=DATABASE_URL_DESPACHADOR ;;
  gesthor_sesion) VARIABLE=DATABASE_URL_SESION ;;
  *) echo "::error::ROL no permitido"; exit 1 ;;
esac
export ROL
[[ "$SERVICIO" =~ ^srv-[a-z0-9]+$ ]] || { echo "::error::RENDER_SERVICE_ID no tiene el formato srv-..."; exit 1; }
api() { curl --fail --silent --show-error --max-time 30 -H "Authorization: Bearer $RENDER_API_KEY" -H 'Accept: application/json' "$@"; }
py() { python3 -c "import os, sys, urllib.parse as u; $1"; }

# psql sin argumentos sensibles: la URL se pasa como variables PG* en un subshell.
psql_con() {
  local url_var=$1; shift
  (
    eval "$(URL="${!url_var}" py '
import shlex
p = u.urlsplit(os.environ["URL"]); q = dict(u.parse_qsl(p.query))
for k, v in {"PGHOST": p.hostname, "PGPORT": str(p.port or 5432), "PGUSER": u.unquote(p.username or ""),
             "PGPASSWORD": u.unquote(p.password or ""), "PGDATABASE": p.path.lstrip("/"),
             "PGSSLMODE": q.get("sslmode", "require")}.items():
    print(f"export {k}={shlex.quote(v)}")')"
    psql -X -v ON_ERROR_STOP=1 "$@"
  )
}

variables=$(api "https://api.render.com/v1/services/$SERVICIO/env-vars?limit=100") ||
  aviso 'No se pudo leer las variables de Render.'
leer() { jq -r --arg k "$1" '.[] | .envVar | select(.key == $k) | .value' <<<"$variables"; }
# La URL base (host, base, sslmode) sale siempre de DATABASE_URL; solo cambian usuario y clave.
base=$(leer DATABASE_URL)
[ -n "$base" ] || aviso "Render no tiene DATABASE_URL; no se activó $ROL."
actual=$(leer "$VARIABLE")
for url in "$base" "$actual"; do
  [ -n "$url" ] || continue
  echo "::add-mask::$url"
  echo "::add-mask::$(URL="$url" py 'print(u.unquote(u.urlsplit(os.environ["URL"]).password or "-"))')"
done
export BASE="$base"

if [ -n "$actual" ] && [ "$(URL="$actual" py 'print(u.urlsplit(os.environ["URL"]).username or "")')" = "$ROL" ]; then
  echo "$VARIABLE ya usa $ROL."
  exit 0
fi

export CLAVE; CLAVE=$(openssl rand -hex 32)
echo "::add-mask::$CLAVE"
NUEVA=$(py '
p = u.urlsplit(os.environ["BASE"]); host = p.hostname + (f":{p.port}" if p.port else "")
clave = u.quote(os.environ["CLAVE"], safe=""); rol = os.environ["ROL"]
print(u.urlunsplit(p._replace(netloc=f"{rol}:{clave}@{host}")))')
echo "::add-mask::$NUEVA"
export NUEVA

# Sin NOSUPERUSER/NOBYPASSRLS: en Neon cambiarlos exige superusuario; la guarda de la migración 0001
# y la prueba de abajo ya garantizan que el rol no salta RLS.
psql_con NEON_URL -q <<'SQL' || aviso "No se pudo habilitar $ROL en Neon; Render sigue como estaba."
\getenv clave CLAVE
\getenv rol ROL
ALTER ROLE :"rol" LOGIN PASSWORD :'clave';
SQL

COMPROBAR="SELECT current_user = '$ROL' AND NOT (r.rolsuper OR r.rolbypassrls OR EXISTS (
  SELECT 1 FROM pg_roles g WHERE g.rolname = 'neon_superuser' AND pg_has_role(current_user, g.oid, 'MEMBER')))
  FROM pg_roles r WHERE r.rolname = current_user"
seguro=''
for intento in $(seq 1 10); do
  seguro=$(psql_con NUEVA -tA -c "$COMPROBAR" 2>/dev/null || true)
  [ "$seguro" = 't' ] && break
  sleep 3
done
[ "$seguro" = 't' ] || aviso "$ROL no pudo conectarse por el pooler o se salta RLS; Render sigue como estaba."

jq -n --arg valor "$NUEVA" '{value: $valor}' |
  api -X PUT -H 'Content-Type: application/json' --data @- \
    "https://api.render.com/v1/services/$SERVICIO/env-vars/$VARIABLE" >/dev/null ||
  aviso "No se pudo actualizar $VARIABLE en Render; sigue como estaba."
echo "$VARIABLE de Render ahora usa $ROL; el despliegue siguiente la toma."
