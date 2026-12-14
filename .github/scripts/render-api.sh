#!/usr/bin/env bash
# Funciones comunes para hablar con la API de Render. Se carga con `source`.
# La llave va en un archivo temporal de cabeceras (permisos 600): nunca en los argumentos de curl.
# Entradas: RENDER_API_KEY y SERVICIO (srv-...). RENDER_API solo para pruebas, con un Render falso local.
[[ "$SERVICIO" =~ ^srv-[a-z0-9]+$ ]] || { echo "::error::RENDER_SERVICE_ID no tiene el formato srv-..."; exit 1; }
# La llave solo viaja a Render: otro destino solo se acepta en loopback, para las pruebas.
[[ -z "${RENDER_API:-}" || "$RENDER_API" =~ ^http://127\.0\.0\.1:[0-9]+/v1$ ]] ||
  { echo "::error::RENDER_API solo puede apuntar a un Render falso local"; exit 1; }
RENDER_API=${RENDER_API:-https://api.render.com/v1}
_cabeceras_render=$(mktemp)
chmod 600 "$_cabeceras_render"
printf 'Authorization: Bearer %s\nAccept: application/json\n' "$RENDER_API_KEY" >"$_cabeceras_render"
trap 'rm -f "$_cabeceras_render" "${_limpiar_al_salir[@]}"' EXIT
_limpiar_al_salir=()
render_api() { curl --fail --silent --show-error --max-time 30 -H @"$_cabeceras_render" "$@"; }

# Imprime el valor de una variable del servicio (vacío si no existe) y lo enmascara en el log.
leer_variable_render() {
  local valor
  valor=$(render_api "$RENDER_API/services/$SERVICIO/env-vars?limit=100" |
    jq -r --arg k "$1" '.[] | .envVar | select(.key == $k) | .value')
  [ -n "$valor" ] && echo "::add-mask::$valor" >&2
  printf '%s' "$valor"
}
