#!/usr/bin/env bash
# Crea una sola vez el secreto compartido entre la API y los Workers de borde (ADR-0010). Render es la
# fuente de verdad: si su variable SECRETO_BORDE no existe o es débil, genera 32 bytes aleatorios y la
# pone; el paso siguiente redespliega la API con ella y el job de Workers la copia a cada Worker.
# Ante cualquier falla avisa y deja Render como estaba: sin secreto, la API rechaza lo del borde.
# Entradas: RENDER_API_KEY y SERVICIO.
set -euo pipefail
source "$(dirname "$0")/render-api.sh"

actual=$(leer_variable_render SECRETO_BORDE) || { echo "::warning::No se pudo leer SECRETO_BORDE de Render."; exit 0; }
if [ "$(printf '%s' "$actual" | wc -c)" -ge 32 ]; then
  echo "SECRETO_BORDE ya existe en Render."
  exit 0
fi
nuevo=$(openssl rand -hex 32)
echo "::add-mask::$nuevo"
jq -n --arg valor "$nuevo" '{value: $valor}' |
  render_api -X PUT -H 'Content-Type: application/json' --data @- \
    "$RENDER_API/services/$SERVICIO/env-vars/SECRETO_BORDE" >/dev/null ||
  { echo "::warning::No se pudo crear SECRETO_BORDE en Render."; exit 0; }
echo "SECRETO_BORDE creado en Render; el despliegue siguiente lo toma."
