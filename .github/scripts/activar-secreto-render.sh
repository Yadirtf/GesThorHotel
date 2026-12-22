#!/usr/bin/env bash
# Crea una sola vez en Render un secreto aleatorio de la API. Render es la fuente de verdad: si la variable
# no existe o no tiene el formato esperado, genera 32 bytes aleatorios (64 hex) y la pone; el paso siguiente
# redespliega la API con ella. Se usa para:
#   - SECRETO_BORDE (ADR-0010): el job de Workers lo copia, derivado, a cada Worker.
#   - CLAVE_SESION (ADR-0012): semilla Ed25519 con la que la API firma los tokens de sesión.
#   - CLAVE_CIFRADO_IDENTIDAD (#62): cifra los secretos de la verificación en dos pasos. Va con SOLO_SI_FALTA=si:
#     reemplazarla dejaría ilegibles todos los secretos y fuera a dueños y administradores, así que con un valor
#     de formato raro el paso falla y no toca nada.
#   - CLAVE_DATOS_HUESPEDES (#72, ADR-0015): cifra los documentos de los huéspedes. También con SOLO_SI_FALTA=si.
# Ante cualquier falla avisa y deja Render como estaba: sin el secreto, la API rechaza lo que dependa de él. Con
# SOLO_SI_FALTA=si la falla detiene el despliegue: la versión nueva no debe salir sin su llave.
# Entradas: RENDER_API_KEY, SERVICIO, VARIABLE (por defecto SECRETO_BORDE) y FORMATO (regex extendida de
# un valor aceptable; por defecto, 32 caracteres o más) y SOLO_SI_FALTA (si: nunca reemplaza un valor que ya
# existe).
set -euo pipefail
source "$(dirname "$0")/render-api.sh"
VARIABLE=${VARIABLE:-SECRETO_BORDE}
FORMATO=${FORMATO:-'^.{32,}$'}
[[ "$VARIABLE" =~ ^[A-Z][A-Z0-9_]*$ ]] || { echo "::error::Nombre de variable inválido."; exit 1; }

if ! actual=$(leer_variable_render "$VARIABLE"); then
  # Sin saber si existe no se crea nada. Para la llave de cifrado es un error: la API no debe quedar sin ella.
  [ "${SOLO_SI_FALTA:-no}" = si ] && { echo "::error::No se pudo leer $VARIABLE de Render; no se toca."; exit 1; }
  echo "::warning::No se pudo leer $VARIABLE de Render."
  exit 0
fi
if printf '%s' "$actual" | grep -qE "$FORMATO"; then
  echo "$VARIABLE ya existe en Render."
  exit 0
fi
if [ "${SOLO_SI_FALTA:-no}" = si ] && [ -n "$actual" ]; then
  echo "::error::$VARIABLE existe en Render con un formato inesperado; no se reemplaza. Revísala a mano."
  exit 1
fi
nuevo=$(openssl rand -hex 32)
echo "::add-mask::$nuevo"
jq -n --arg valor "$nuevo" '{value: $valor}' |
  render_api -X PUT -H 'Content-Type: application/json' --data @- \
    "$RENDER_API/services/$SERVICIO/env-vars/$VARIABLE" >/dev/null ||
  {
    [ "${SOLO_SI_FALTA:-no}" = si ] && { echo "::error::No se pudo crear $VARIABLE en Render."; exit 1; }
    echo "::warning::No se pudo crear $VARIABLE en Render."
    exit 0
  }
echo "$VARIABLE creado en Render; el despliegue siguiente lo toma."
