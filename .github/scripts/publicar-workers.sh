#!/usr/bin/env bash
# Publica cada Worker de borde (workers/<servicio>/wrangler.jsonc, ADR-0010) con NUCLEO_URL = API_URL y su
# llave propia como SECRETO_NUCLEO. La llave se deriva del SECRETO_BORDE maestro que la API guarda en
# Render: HMAC-SHA256(maestro, "gesthor-borde-v1:<servicio>"); el maestro nunca llega a un Worker.
# El nombre de la carpeta es el nombre del servicio que el Worker firma (SERVICIO en su composicion.ts).
# Entradas: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, RENDER_API_KEY, SERVICIO y API_URL.
set -euo pipefail
source "$(dirname "$0")/render-api.sh"

[[ "$API_URL" =~ ^https://[a-z0-9.-]+(:[0-9]+)?/?$ ]] || { echo "::error::API_URL debe ser https://dominio"; exit 1; }
origen="${API_URL%/}"
MAESTRO=$(leer_variable_render SECRETO_BORDE)
[ "$(printf '%s' "$MAESTRO" | wc -c)" -ge 32 ] ||
  { echo "::error::Render no tiene un SECRETO_BORDE de 32 bytes o más; el paso de la API debió crearlo."; exit 1; }
export MAESTRO
# Desde aquí la llave de Render ya no hace falta: wrangler y el bundle no la ven.
unset RENDER_API_KEY

# Deriva la llave con el maestro por entorno, nunca como argumento de proceso.
derivar() {
  python3 -I -c 'import hashlib, hmac, os, sys
print(hmac.new(os.environ["MAESTRO"].encode(), ("gesthor-borde-v1:" + sys.argv[1]).encode(), hashlib.sha256).hexdigest())' "$1"
}

publicados=0
for configuracion in workers/*/wrangler.jsonc; do
  carpeta=$(dirname "$configuracion")
  servicio=$(basename "$carpeta")
  [[ "$servicio" =~ ^[a-z][a-z0-9-]{1,39}$ ]] || { echo "::error::$carpeta no es un nombre de servicio válido"; exit 1; }
  # Un build propio correría código arbitrario con el token de Cloudflare en el entorno.
  if grep -Eq '"build"[[:space:]]*:' "$configuracion"; then
    echo "::error::$configuracion define build; los Workers se empaquetan solo con wrangler"; exit 1
  fi
  llave=$(derivar "$servicio")
  echo "::add-mask::$llave"
  secretos=$(mktemp)
  chmod 600 "$secretos"
  _limpiar_al_salir+=("$secretos")
  jq -n --arg llave "$llave" '{SECRETO_NUCLEO: $llave}' >"$secretos"
  echo "Publicando $carpeta como $servicio"
  # El secreto va en el mismo despliegue: el Worker nunca queda publicado sin él.
  (cd "$carpeta" && env -u MAESTRO pnpm exec wrangler deploy --var "NUCLEO_URL:$origen" --secrets-file "$secretos" </dev/null)
  rm -f "$secretos"
  publicados=$((publicados + 1))
done
[ "$publicados" -gt 0 ] || { echo "::error::No hay Workers en workers/*/wrangler.jsonc"; exit 1; }
echo "$publicados Worker(s) publicados"
