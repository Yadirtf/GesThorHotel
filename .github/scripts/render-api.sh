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

# Imprime el valor de una variable del servicio y lo enmascara en el log. Pide esa sola variable (sin paginar
# una lista): 404 explícito = no existe (imprime vacío); cualquier otra falla de red, de Render o de forma de la
# respuesta devuelve 1, para que nadie confunda «no se pudo leer» con «no existe» y reemplace un secreto vivo.
leer_variable_render() {
  local cuerpo codigo valor
  cuerpo=$(mktemp); _limpiar_al_salir+=("$cuerpo")
  codigo=$(curl --silent --show-error --max-time 30 -H @"$_cabeceras_render" -o "$cuerpo" -w '%{http_code}' \
    "$RENDER_API/services/$SERVICIO/env-vars/$1") || return 1
  [ "$codigo" = 404 ] && return 0
  [ "$codigo" = 200 ] || return 1
  valor=$(jq -er --arg k "$1" 'select(.key == $k) | .value | strings' "$cuerpo") || return 1
  [ -n "$valor" ] && echo "::add-mask::$valor" >&2
  printf '%s' "$valor"
}
