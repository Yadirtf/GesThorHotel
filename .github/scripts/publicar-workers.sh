#!/usr/bin/env bash
# Publica cada Worker de borde (workers/<nombre>/wrangler.jsonc, ADR-0010) con NUCLEO_URL = API_URL y le
# pone como SECRETO_NUCLEO el SECRETO_BORDE que la API tiene en Render (la fuente de verdad).
# Entradas: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, RENDER_API_KEY, SERVICIO y API_URL.
# El secreto entra a wrangler por stdin: nunca como argumento ni en el log.
set -euo pipefail
source "$(dirname "$0")/render-api.sh"

[[ "$API_URL" =~ ^https://[a-z0-9.-]+(:[0-9]+)?/?$ ]] || { echo "::error::API_URL debe ser https://dominio"; exit 1; }
origen="${API_URL%/}"
secreto=$(leer_variable_render SECRETO_BORDE)
[ "$(printf '%s' "$secreto" | wc -c)" -ge 32 ] ||
  { echo "::error::Render no tiene un SECRETO_BORDE de 32 bytes o más; el paso de la API debió crearlo."; exit 1; }

publicados=0
for configuracion in workers/*/wrangler.jsonc; do
  carpeta=$(dirname "$configuracion")
  echo "Publicando $carpeta"
  (
    cd "$carpeta"
    pnpm exec wrangler deploy --var "NUCLEO_URL:$origen" </dev/null
    printf '%s' "$secreto" | pnpm exec wrangler secret put SECRETO_NUCLEO
  )
  publicados=$((publicados + 1))
done
[ "$publicados" -gt 0 ] || { echo "::error::No hay Workers en workers/*/wrangler.jsonc"; exit 1; }
echo "$publicados Worker(s) publicados"
