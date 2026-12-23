#!/usr/bin/env bash
# Paso 1 de la publicación de Workers (ADR-0010): lee el SECRETO_BORDE maestro de Render y deja en DESTINO
# un archivo de secretos por Worker (`<servicio>.json`, permisos 600) con su llave propia,
# HMAC-SHA256(maestro, "gesthor-borde-v1:<servicio>"). Corre en un paso aparte para que el proceso que
# lanza wrangler nunca tenga la llave de Render ni el maestro en su entorno.
# El nombre de la carpeta workers/<servicio>/ es el del servicio que el Worker firma.
# Entradas: RENDER_API_KEY, SERVICIO y DESTINO (carpeta nueva fuera del repositorio).
set -euo pipefail
source "$(dirname "$0")/render-api.sh"

MAESTRO=$(leer_variable_render SECRETO_BORDE)
[ "$(printf '%s' "$MAESTRO" | wc -c)" -ge 32 ] ||
  { echo "::error::Render no tiene un SECRETO_BORDE de 32 bytes o más; el paso de la API debió crearlo."; exit 1; }
export MAESTRO
# Secretos propios de un Worker, además de su llave. Si aún no están en Render se publica sin ellos y el Worker
# responde 503 a lo que los necesita: no frenan a los demás.
WOMPI_SECRETO_EVENTOS=$(leer_variable_render WOMPI_SECRETO_EVENTOS)
export WOMPI_SECRETO_EVENTOS
umask 077
mkdir -p "$DESTINO"

derivados=0
for configuracion in workers/*/wrangler.jsonc; do
  servicio=$(basename "$(dirname "$configuracion")")
  [[ "$servicio" =~ ^[a-z][a-z0-9-]{1,39}$ ]] || { echo "::error::workers/$servicio no es un nombre de servicio válido"; exit 1; }
  [ "$servicio" != nucleo ] || { echo "::error::nucleo es el nombre reservado de la API, no de un Worker"; exit 1; }
  # Llave y maestro solo por entorno y builtins: nunca en argumentos de proceso.
  SERVICIO_BORDE="$servicio" python3 -I -c 'import hashlib, hmac, json, os
llave = hmac.new(os.environ["MAESTRO"].encode(), ("gesthor-borde-v1:" + os.environ["SERVICIO_BORDE"]).encode(), hashlib.sha256).hexdigest()
print("::add-mask::" + llave)
secretos = {"SECRETO_NUCLEO": llave}
if os.environ["SERVICIO_BORDE"] == "wompi-eventos" and os.environ["WOMPI_SECRETO_EVENTOS"]:
    secretos["WOMPI_SECRETO_EVENTOS"] = os.environ["WOMPI_SECRETO_EVENTOS"]
open(os.path.join(os.environ["DESTINO"], os.environ["SERVICIO_BORDE"] + ".json"), "w").write(json.dumps(secretos))'
  derivados=$((derivados + 1))
done
[ "$derivados" -gt 0 ] || { echo "::error::No hay Workers en workers/*/wrangler.jsonc"; exit 1; }
[ -n "$WOMPI_SECRETO_EVENTOS" ] || echo "::warning::Falta WOMPI_SECRETO_EVENTOS en Render: wompi-eventos sigue con el que tuviera, o sin recibir eventos"
echo "Llaves de $derivados Worker(s) listas"
