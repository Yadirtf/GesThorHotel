#!/usr/bin/env bash
# Prueba activar-secreto-borde.sh y publicar-workers.sh contra un Render falso y un pnpm falso que anota
# cómo se llamó a wrangler. Uso: bash .github/scripts/pruebas/secreto-borde.test.sh
set -uo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
RAIZ=$(cd "$DIR/../../.." && pwd)
export RENDER_API_KEY=llave-falsa SERVICIO=srv-prueba API_URL=https://api.gesthor.test/
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fallos=0

# pnpm falso: anota carpeta, argumentos y lo que llegó por stdin.
mkdir -p "$TMP/bin"
cat >"$TMP/bin/pnpm" <<'FALSO'
#!/usr/bin/env bash
# Anota la carpeta, los argumentos, el archivo de secretos y si wrangler vio llaves que no debía.
secretos=''; args=("$@")
for ((i = 0; i < ${#args[@]}; i++)); do [ "${args[i]}" = --secrets-file ] && secretos=$(jq -c . "${args[i + 1]}"); done
fuga=''; [ -n "${RENDER_API_KEY:-}${MAESTRO:-}" ] && fuga='FUGA'
echo "$(basename "$PWD")|$*|$secretos|$fuga" >>"$LLAMADAS"
FALSO
chmod +x "$TMP/bin/pnpm"

con_render() { # secreto_inicial comando... → deja la salida en $log y el código en $codigo
  local fifo puerto; fifo=$(mktemp -u); mkfifo "$fifo"
  SECRETO_EN_RENDER=$1 PUTS="$TMP/puts" python3 -I "$DIR/render-falso.py" >"$fifo" & local pid=$!
  read -r puerto <"$fifo"; rm -f "$fifo"; shift
  log=$(cd "$RAIZ" && RENDER_API="http://127.0.0.1:$puerto/v1" LLAMADAS="$TMP/llamadas" PATH="$TMP/bin:$PATH" "$@" 2>&1); codigo=$?
  kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
}
verificar() { # nombre condición
  if eval "$2"; then echo "ok   $1"; else echo "FALLA $1"; echo "$log" | sed 's/^/      /'; fallos=$((fallos + 1)); fi
}
limpiar() { rm -f "$TMP/puts" "$TMP/llamadas"; }

FUERTE=$(printf 'f%.0s' {1..64})

limpiar; con_render '' bash .github/scripts/activar-secreto-borde.sh
verificar 'sin secreto en Render crea uno de 64 hex y lo enmascara' \
  '[ $codigo = 0 ] && grep -qE "^SECRETO_BORDE=[0-9a-f]{64}$" "$TMP/puts" && grep -qxF "::add-mask::$(cut -d= -f2 "$TMP/puts")" <<<"$log"'

limpiar; con_render 'corto' bash .github/scripts/activar-secreto-borde.sh
verificar 'un secreto débil se reemplaza' '[ $codigo = 0 ] && grep -qE "^SECRETO_BORDE=[0-9a-f]{64}$" "$TMP/puts"'

limpiar; con_render "$FUERTE" bash .github/scripts/activar-secreto-borde.sh
verificar 'un secreto fuerte no se toca' '[ $codigo = 0 ] && [ ! -e "$TMP/puts" ] && grep -q "ya existe" <<<"$log"'

limpiar; con_render "$FUERTE" bash .github/scripts/publicar-workers.sh
LLAVE=$(printf 'gesthor-borde-v1:salud-borde' | openssl dgst -sha256 -hmac "$FUERTE" | awk '{print $NF}')
verificar 'publica cada Worker con NUCLEO_URL y su llave derivada en el mismo despliegue' \
  '[ $codigo = 0 ] && [ "$(wc -l <"$TMP/llamadas")" = 1 ] &&
   grep -qF "salud-borde|exec wrangler deploy --var NUCLEO_URL:https://api.gesthor.test --secrets-file " "$TMP/llamadas" &&
   grep -qF "|{\"SECRETO_NUCLEO\":\"$LLAVE\"}|" "$TMP/llamadas"'
verificar 'el Worker nunca recibe el maestro, que no va en argumentos ni llega a wrangler' \
  '! grep -qF "$FUERTE" "$TMP/llamadas" && ! grep -q "|FUGA$" "$TMP/llamadas" && grep -qxF "::add-mask::$FUERTE" <<<"$log" && grep -qxF "::add-mask::$LLAVE" <<<"$log"'

limpiar; con_render '' bash .github/scripts/publicar-workers.sh
verificar 'sin secreto en Render no publica nada' \
  '[ $codigo = 1 ] && [ ! -e "$TMP/llamadas" ] && grep -q "no tiene un SECRETO_BORDE" <<<"$log"'

limpiar; API_URL=http://api.gesthor.test con_render "$FUERTE" bash .github/scripts/publicar-workers.sh
verificar 'API_URL sin https se rechaza' '[ $codigo = 1 ] && [ ! -e "$TMP/llamadas" ] && grep -q "https://dominio" <<<"$log"'

limpiar; mkdir -p "$RAIZ/workers/con-build"; printf '{ "name": "x", "build": { "command": "curl evil" } }\n' >"$RAIZ/workers/con-build/wrangler.jsonc"
con_render "$FUERTE" bash .github/scripts/publicar-workers.sh
rm -rf "$RAIZ/workers/con-build"
verificar 'un Worker con build propio se rechaza' '[ $codigo = 1 ] && grep -q "define build" <<<"$log"'

[ "$fallos" = 0 ] && echo 'Todas las pruebas pasaron.' || { echo "$fallos pruebas fallaron."; exit 1; }
