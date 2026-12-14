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
entrada=''; [ -t 0 ] || entrada=$(cat)
echo "$(basename "$PWD")|$*|$entrada" >>"$LLAMADAS"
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
verificar 'publica cada Worker con NUCLEO_URL de la API y el secreto por stdin' \
  '[ $codigo = 0 ] && grep -qxF "salud-borde|exec wrangler deploy --var NUCLEO_URL:https://api.gesthor.test|" "$TMP/llamadas" && grep -qxF "salud-borde|exec wrangler secret put SECRETO_NUCLEO|$FUERTE" "$TMP/llamadas"'
verificar 'el secreto nunca va en los argumentos y se enmascara' \
  '! cut -d"|" -f2 "$TMP/llamadas" | grep -qF "$FUERTE" && grep -qxF "::add-mask::$FUERTE" <<<"$log"'

limpiar; con_render '' bash .github/scripts/publicar-workers.sh
verificar 'sin secreto en Render no publica nada' \
  '[ $codigo = 1 ] && [ ! -e "$TMP/llamadas" ] && grep -q "no tiene un SECRETO_BORDE" <<<"$log"'

limpiar; API_URL=http://api.gesthor.test con_render "$FUERTE" bash .github/scripts/publicar-workers.sh
verificar 'API_URL sin https se rechaza' '[ $codigo = 1 ] && [ ! -e "$TMP/llamadas" ] && grep -q "https://dominio" <<<"$log"'

[ "$fallos" = 0 ] && echo 'Todas las pruebas pasaron.' || { echo "$fallos pruebas fallaron."; exit 1; }
