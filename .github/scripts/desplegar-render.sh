#!/usr/bin/env bash
# Despliega en Render el commit exacto que pasó el CI y espera a que quede en línea.
# Render responde 201 con el despliegue creado o 202 sin cuerpo cuando lo deja en cola detrás de otro
# (por ejemplo, el que dispara un cambio de variables). En el segundo caso el id se busca por commit.
# Entradas por entorno: RENDER_API_KEY, SERVICIO (srv-...) y SHA (40 hex).
# Opcionales para pruebas: RENDER_API (URL base), ESPERA (segundos entre consultas), INTENTOS.
set -euo pipefail

RENDER_API=${RENDER_API:-https://api.render.com/v1}
ESPERA=${ESPERA:-15}
INTENTOS=${INTENTOS:-80}

[[ "$SERVICIO" =~ ^srv-[a-z0-9]+$ ]] || { echo "::error::RENDER_SERVICE_ID no tiene el formato srv-..."; exit 1; }
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "::error::El commit a desplegar no es un SHA completo"; exit 1; }

api() { curl --fail --silent --show-error --max-time 30 -H "Authorization: Bearer $RENDER_API_KEY" -H 'Accept: application/json' "$@"; }
cuerpo=$(mktemp)
trap 'rm -f "$cuerpo"' EXIT

codigo=$(api -o "$cuerpo" -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
  -d "{\"commitId\":\"$SHA\",\"clearCache\":\"do_not_clear\"}" \
  "$RENDER_API/services/$SERVICIO/deploys")

despliegue=''
if [ "$codigo" = 201 ]; then
  despliegue=$(jq -r '.id // empty' "$cuerpo" 2>/dev/null || true)
fi
if [ -z "$despliegue" ]; then
  echo "Render respondió $codigo sin id: el despliegue quedó en cola; lo busco por commit."
  for _ in $(seq 1 12); do
    despliegue=$(api "$RENDER_API/services/$SERVICIO/deploys?limit=20" |
      jq -r --arg sha "$SHA" '[.[] | .deploy | select(.commit.id == $sha)] | sort_by(.createdAt) | last | .id // empty')
    [ -n "$despliegue" ] && break
    sleep "$ESPERA"
  done
fi
[[ "$despliegue" =~ ^dep-[a-z0-9]+$ ]] || { echo "::error::No encontré en Render el despliegue del commit $SHA"; exit 1; }
echo "Despliegue $despliegue del commit $SHA"

for _ in $(seq 1 "$INTENTOS"); do
  estado=$(api "$RENDER_API/services/$SERVICIO/deploys/$despliegue" | jq -r '.status // empty')
  case "$estado" in
    live) echo "API en línea"; exit 0 ;;
    build_failed|update_failed|canceled|deactivated|pre_deploy_failed)
      echo "::error::Render terminó en estado $estado"; exit 1 ;;
  esac
  sleep "$ESPERA"
done
echo "::error::Render no terminó a tiempo (último estado: ${estado:-desconocido})"
exit 1
