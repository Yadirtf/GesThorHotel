#!/usr/bin/env bash
# Pasa la API al rol gesthor_app (ADR-0005), una sola vez y sin que la clave salga del runner:
#   1. si DATABASE_URL de Render ya usa gesthor_app, no hace nada;
#   2. genera una clave aleatoria, habilita LOGIN en Neon con el rol dueño (enviando solo el verificador
#      SCRAM, nunca la clave) y prueba por el pooler que el rol conecta y no se salta RLS;
#   3. solo si la prueba pasa, cambia DATABASE_URL en Render (el paso siguiente redespliega con ella).
# Ante cualquier falla deja Render como estaba y avisa: nunca tumba la API.
# Las URLs y claves viajan por variables de entorno, nunca como argumentos de proceso.
# Entradas: NEON_URL (URL directa del dueño), RENDER_API_KEY, SERVICIO.
set -euo pipefail

aviso() { echo "::warning::$1"; exit 0; }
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

actual=$(api "https://api.render.com/v1/services/$SERVICIO/env-vars?limit=100" |
  jq -r '.[] | .envVar | select(.key == "DATABASE_URL") | .value') || aviso 'No se pudo leer DATABASE_URL de Render.'
[ -n "$actual" ] || aviso 'Render no tiene DATABASE_URL; no se activó gesthor_app.'
echo "::add-mask::$actual"
export ACTUAL="$actual"
echo "::add-mask::$(py 'print(u.unquote(u.urlsplit(os.environ["ACTUAL"]).password or "-"))')"

if [ "$(py 'print(u.urlsplit(os.environ["ACTUAL"]).username or "")')" = 'gesthor_app' ]; then
  echo 'La API ya usa gesthor_app.'
  exit 0
fi

export CLAVE; CLAVE=$(openssl rand -hex 32)
echo "::add-mask::$CLAVE"
NUEVA=$(py '
p = u.urlsplit(os.environ["ACTUAL"]); host = p.hostname + (f":{p.port}" if p.port else "")
clave = u.quote(os.environ["CLAVE"], safe="")
print(u.urlunsplit(p._replace(netloc=f"gesthor_app:{clave}@{host}")))')
echo "::add-mask::$NUEVA"
export NUEVA

# Verificador SCRAM-SHA-256 (RFC 7677): Neon guarda el mismo formato y nunca recibe la clave en claro.
VERIFICADOR=$(py '
import base64, hashlib, hmac
sal = os.urandom(16); it = 4096
sal_clave = hashlib.pbkdf2_hmac("sha256", os.environ["CLAVE"].encode(), sal, it)
cliente = hmac.new(sal_clave, b"Client Key", "sha256").digest()
servidor = hmac.new(sal_clave, b"Server Key", "sha256").digest()
b = lambda x: base64.b64encode(x).decode()
print(f"SCRAM-SHA-256${it}:{b(sal)}${b(hashlib.sha256(cliente).digest())}:{b(servidor)}")')

# Sin NOSUPERUSER/NOBYPASSRLS: en Neon cambiarlos exige superusuario; la guarda de la migración 0001
# y la prueba de abajo ya garantizan que el rol no salta RLS.
psql_con NEON_URL -q -v verificador="$VERIFICADOR" <<'SQL' || aviso 'No se pudo habilitar gesthor_app en Neon; Render sigue con el rol anterior.'
ALTER ROLE gesthor_app LOGIN PASSWORD :'verificador';
SQL

COMPROBAR="SELECT current_user = 'gesthor_app' AND NOT (r.rolsuper OR r.rolbypassrls OR EXISTS (
  SELECT 1 FROM pg_roles g WHERE g.rolname = 'neon_superuser' AND pg_has_role(current_user, g.oid, 'MEMBER')))
  FROM pg_roles r WHERE r.rolname = current_user"
seguro=''
for intento in $(seq 1 10); do
  seguro=$(psql_con NUEVA -tA -c "$COMPROBAR" 2>/dev/null || true)
  [ "$seguro" = 't' ] && break
  sleep 3
done
[ "$seguro" = 't' ] || aviso 'gesthor_app no pudo conectarse por el pooler o se salta RLS; Render sigue con el rol anterior.'

jq -n --arg valor "$NUEVA" '{value: $valor}' |
  api -X PUT -H 'Content-Type: application/json' --data @- \
    "https://api.render.com/v1/services/$SERVICIO/env-vars/DATABASE_URL" >/dev/null ||
  aviso 'No se pudo actualizar DATABASE_URL en Render; sigue con el rol anterior.'
echo 'DATABASE_URL de Render ahora usa gesthor_app; el despliegue siguiente la toma.'
