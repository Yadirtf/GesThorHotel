#!/usr/bin/env bash
# Paso 2 de la publicación de Workers (ADR-0010): publica cada workers/<servicio>/ con NUCLEO_URL = API_URL
# y su llave (SECRETO_NUCLEO) en el mismo despliegue, desde el archivo que dejó derivar-llaves-borde.sh.
# Este proceso no tiene la llave de Render ni el maestro. Antes valida la configuración que leerá wrangler.
# Entradas: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, API_URL y LLAVES (carpeta del paso 1).
set -euo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)

[ -z "${RENDER_API_KEY:-}${MAESTRO:-}" ] || { echo "::error::Este paso no debe recibir la llave de Render ni el maestro"; exit 1; }
[[ "$API_URL" =~ ^https://[a-z0-9.-]+(:[0-9]+)?/?$ ]] || { echo "::error::API_URL debe ser https://dominio"; exit 1; }
origen="${API_URL%/}"

publicados=0
for configuracion in workers/*/wrangler.jsonc; do
  carpeta=$(dirname "$configuracion")
  servicio=$(basename "$carpeta")
  secretos="$LLAVES/$servicio.json"
  [ -f "$secretos" ] || { echo "::error::Falta la llave de $servicio"; exit 1; }
  python3 -I "$DIR/validar-wrangler.py" "$carpeta"
  echo "Publicando $carpeta como $servicio"
  (cd "$carpeta" && pnpm exec wrangler deploy --config wrangler.jsonc --var "NUCLEO_URL:$origen" --secrets-file "$secretos" </dev/null)
  publicados=$((publicados + 1))
done
[ "$publicados" -gt 0 ] || { echo "::error::No hay Workers en workers/*/wrangler.jsonc"; exit 1; }
rm -rf "$LLAVES"
echo "$publicados Worker(s) publicados"
