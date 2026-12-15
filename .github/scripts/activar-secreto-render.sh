#!/usr/bin/env bash
# Crea una sola vez en Render un secreto aleatorio de la API. Render es la fuente de verdad: si la variable
# no existe o no tiene el formato esperado, genera 32 bytes aleatorios (64 hex) y la pone; el paso siguiente
# redespliega la API con ella. Se usa para:
#   - SECRETO_BORDE (ADR-0010): el job de Workers lo copia, derivado, a cada Worker.
#   - CLAVE_SESION (ADR-0012): semilla Ed25519 con la que la API firma los tokens de sesión.
# Ante cualquier falla avisa y deja Render como estaba: sin el secreto, la API rechaza lo que dependa de él.
# Entradas: RENDER_API_KEY, SERVICIO, VARIABLE (por defecto SECRETO_BORDE) y FORMATO (regex extendida de
# un valor aceptable; por defecto, 32 caracteres o más).
set -euo pipefail
source "$(dirname "$0")/render-api.sh"
VARIABLE=${VARIABLE:-SECRETO_BORDE}
FORMATO=${FORMATO:-'^.{32,}$'}
[[ "$VARIABLE" =~ ^[A-Z][A-Z0-9_]*$ ]] || { echo "::error::Nombre de variable inválido."; exit 1; }

actual=$(leer_variable_render "$VARIABLE") || { echo "::warning::No se pudo leer $VARIABLE de Render."; exit 0; }
if printf '%s' "$actual" | grep -qE "$FORMATO"; then
  echo "$VARIABLE ya existe en Render."
  exit 0
fi
nuevo=$(openssl rand -hex 32)
echo "::add-mask::$nuevo"
jq -n --arg valor "$nuevo" '{value: $valor}' |
  render_api -X PUT -H 'Content-Type: application/json' --data @- \
    "$RENDER_API/services/$SERVICIO/env-vars/$VARIABLE" >/dev/null ||
  { echo "::warning::No se pudo crear $VARIABLE en Render."; exit 0; }
echo "$VARIABLE creado en Render; el despliegue siguiente lo toma."
