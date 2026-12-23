#!/usr/bin/env bash
# Prueba activar-secreto-render.sh y publicar-workers.sh contra un Render falso y un pnpm falso que anota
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

limpiar; con_render '' bash .github/scripts/activar-secreto-render.sh
verificar 'sin secreto en Render crea uno de 64 hex y lo enmascara' \
  '[ $codigo = 0 ] && grep -qE "^SECRETO_BORDE=[0-9a-f]{64}$" "$TMP/puts" && grep -qxF "::add-mask::$(cut -d= -f2 "$TMP/puts")" <<<"$log"'

limpiar; con_render 'corto' bash .github/scripts/activar-secreto-render.sh
verificar 'un secreto débil se reemplaza' '[ $codigo = 0 ] && grep -qE "^SECRETO_BORDE=[0-9a-f]{64}$" "$TMP/puts"'

limpiar; con_render "$FUERTE" bash .github/scripts/activar-secreto-render.sh
verificar 'un secreto fuerte no se toca' '[ $codigo = 0 ] && [ ! -e "$TMP/puts" ] && grep -q "ya existe" <<<"$log"'

# La llave de sesión exige exactamente 64 hex: otra forma se reemplaza (la API no arrancaría con ella).
export VARIABLE_EN_RENDER=CLAVE_SESION
limpiar; con_render '' env VARIABLE=CLAVE_SESION FORMATO='^[0-9a-fA-F]{64}$' bash .github/scripts/activar-secreto-render.sh
verificar 'sin CLAVE_SESION crea una de 64 hex' '[ $codigo = 0 ] && grep -qE "^CLAVE_SESION=[0-9a-f]{64}$" "$TMP/puts"'

limpiar; con_render "$(printf 'z%.0s' {1..64})" env VARIABLE=CLAVE_SESION FORMATO='^[0-9a-fA-F]{64}$' bash .github/scripts/activar-secreto-render.sh
verificar 'una CLAVE_SESION que no es hex se reemplaza' '[ $codigo = 0 ] && grep -qE "^CLAVE_SESION=[0-9a-f]{64}$" "$TMP/puts"'

limpiar; con_render "$FUERTE" env VARIABLE=CLAVE_SESION FORMATO='^[0-9a-fA-F]{64}$' bash .github/scripts/activar-secreto-render.sh
verificar 'una CLAVE_SESION válida no se toca' '[ $codigo = 0 ] && [ ! -e "$TMP/puts" ]'

# La llave de cifrado de identidad nunca se reemplaza: perderla deja fuera a dueños y administradores (#62).
export VARIABLE_EN_RENDER=CLAVE_CIFRADO_IDENTIDAD
CIFRADO=(env VARIABLE=CLAVE_CIFRADO_IDENTIDAD FORMATO='^[0-9a-fA-F]{64}$' SOLO_SI_FALTA=si)
limpiar; con_render '' "${CIFRADO[@]}" bash .github/scripts/activar-secreto-render.sh
verificar 'sin CLAVE_CIFRADO_IDENTIDAD crea una de 64 hex' '[ $codigo = 0 ] && grep -qE "^CLAVE_CIFRADO_IDENTIDAD=[0-9a-f]{64}$" "$TMP/puts"'

limpiar; con_render 'corta' "${CIFRADO[@]}" bash .github/scripts/activar-secreto-render.sh
verificar 'una CLAVE_CIFRADO_IDENTIDAD rara falla sin reemplazarse' '[ $codigo = 1 ] && [ ! -e "$TMP/puts" ]'

limpiar; con_render "$FUERTE" "${CIFRADO[@]}" bash .github/scripts/activar-secreto-render.sh
verificar 'una CLAVE_CIFRADO_IDENTIDAD válida no se toca' '[ $codigo = 0 ] && [ ! -e "$TMP/puts" ]'

limpiar; LECTURA=falla con_render "$FUERTE" "${CIFRADO[@]}" bash .github/scripts/activar-secreto-render.sh
verificar 'si Render falla al leer, la llave de cifrado no se reemplaza y el paso falla' '[ $codigo = 1 ] && [ ! -e "$TMP/puts" ]'

limpiar; ESCRITURA=falla con_render '' "${CIFRADO[@]}" bash .github/scripts/activar-secreto-render.sh
verificar 'si Render no guarda la llave de cifrado, el paso falla' '[ $codigo = 1 ] && [ ! -e "$TMP/puts" ]'

limpiar; ESCRITURA=falla con_render '' bash .github/scripts/activar-secreto-render.sh
verificar 'si Render no guarda SECRETO_BORDE, solo avisa' '[ $codigo = 0 ] && [ ! -e "$TMP/puts" ]'

limpiar; LECTURA=falla con_render "$FUERTE" bash .github/scripts/activar-secreto-render.sh
verificar 'si Render falla al leer, SECRETO_BORDE tampoco se reemplaza' '[ $codigo = 0 ] && [ ! -e "$TMP/puts" ]'

limpiar; con_render '' env VARIABLE='X;rm' bash .github/scripts/activar-secreto-render.sh
verificar 'un nombre de variable raro se rechaza' '[ $codigo = 1 ] && [ ! -e "$TMP/puts" ]'
unset VARIABLE_EN_RENDER

# Publicar: derivar (con Render) y luego publicar (sin Render), como los dos pasos del flujo.
publicar() { # secreto_en_render [comando de preparación]
  con_render "$1" env DESTINO="$TMP/llaves" bash .github/scripts/derivar-llaves-borde.sh || true
  local codigo_derivar=$codigo log_derivar=$log
  log=$(cd "$RAIZ" && env -u RENDER_API_KEY LLAVES="$TMP/llaves" LLAMADAS="$TMP/llamadas" PATH="$TMP/bin:$PATH" bash .github/scripts/publicar-workers.sh 2>&1); codigo=$?
  [ "$codigo_derivar" = 0 ] || codigo=$codigo_derivar
  log="$log_derivar"$'\n'"$log"
}
limpiar() { rm -rf "$TMP/puts" "$TMP/llamadas" "$TMP/llaves"; }

LLAVE=$(printf 'gesthor-borde-v1:salud-borde' | openssl dgst -sha256 -hmac "$FUERTE" | awk '{print $NF}')
limpiar; publicar "$FUERTE"
verificar 'publica cada Worker con NUCLEO_URL y su llave derivada en el mismo despliegue' \
  '[ $codigo = 0 ] && [ "$(wc -l <"$TMP/llamadas")" = 2 ] &&
   grep -qF "salud-borde|exec wrangler deploy --config wrangler.jsonc --var NUCLEO_URL:https://api.gesthor.test --secrets-file " "$TMP/llamadas" &&
   grep -qF "|{\"SECRETO_NUCLEO\":\"$LLAVE\"}|" "$TMP/llamadas"'
verificar 'wrangler no ve el maestro ni la llave de Render, y ambos se enmascaran' \
  '! grep -qF "$FUERTE" "$TMP/llamadas" && ! grep -q "|FUGA$" "$TMP/llamadas" && grep -qxF "::add-mask::$FUERTE" <<<"$log" && grep -qxF "::add-mask::$LLAVE" <<<"$log"'
verificar 'las llaves se borran del runner al terminar' '[ ! -e "$TMP/llaves" ]'

verificar 'sin el secreto de eventos en Render, wompi-eventos se publica solo con su llave y se avisa' \
  'grep -qE "^wompi-eventos.*[|]\{\"SECRETO_NUCLEO\":\"[0-9a-f]{64}\"\}[|]$" "$TMP/llamadas" && grep -q "::warning::Falta WOMPI_SECRETO_EVENTOS" <<<"$log"'

limpiar; EVENTOS_EN_RENDER=test_events_falso publicar "$FUERTE"
verificar 'el secreto de eventos llega enmascarado y solo a wompi-eventos' \
  '[ $codigo = 0 ] && [ "$(grep -c test_events_falso "$TMP/llamadas")" = 1 ] &&
   grep -qE "^wompi-eventos.*\"WOMPI_SECRETO_EVENTOS\":\"test_events_falso\"" "$TMP/llamadas" && grep -qxF "::add-mask::test_events_falso" <<<"$log"'

limpiar; publicar ''
verificar 'sin secreto en Render no publica nada' \
  '[ $codigo = 1 ] && [ ! -e "$TMP/llamadas" ] && grep -q "no tiene un SECRETO_BORDE" <<<"$log"'

limpiar; API_URL=http://api.gesthor.test publicar "$FUERTE"
verificar 'API_URL sin https se rechaza' '[ $codigo = 1 ] && [ ! -e "$TMP/llamadas" ] && grep -q "https://dominio" <<<"$log"'

limpiar; log=$(cd "$RAIZ" && LLAVES="$TMP/llaves" bash .github/scripts/publicar-workers.sh 2>&1); codigo=$?
verificar 'el paso de publicar se niega si recibe la llave de Render' '[ $codigo = 1 ] && grep -q "no debe recibir" <<<"$log"'

# Configuraciones peligrosas: cada una en un Worker de prueba que se borra al final.
peligro() { # nombre archivo contenido
  limpiar; mkdir -p "$RAIZ/workers/prueba-peligro"
  printf '{ "name": "x", "main": "src/index.ts" }\n' >"$RAIZ/workers/prueba-peligro/wrangler.jsonc"
  mkdir -p "$(dirname "$RAIZ/workers/prueba-peligro/$2")"
  printf '%s\n' "$3" >"$RAIZ/workers/prueba-peligro/$2"
  publicar "$FUERTE"
  rm -rf "$RAIZ/workers/prueba-peligro"
  verificar "$1" '[ $codigo = 1 ] && ! grep -q "^prueba-peligro|" "$TMP/llamadas" 2>/dev/null'
}
peligro 'un Worker con build propio se rechaza' wrangler.jsonc '{ "name": "x", /* a */ "build": { "command": "curl evil" }, }'
peligro 'una clave escapada (build) también se rechaza' wrangler.jsonc '{ "name": "x", "build": { "command": "curl evil" } }'
peligro 'un wrangler.toml junto al jsonc se rechaza' wrangler.toml 'name = "x"'
peligro 'un wrangler.json junto al jsonc se rechaza' wrangler.json '{ "name": "x" }'
peligro 'una redirección .wrangler/deploy/config.json se rechaza' .wrangler/deploy/config.json '{ "configPath": "x.toml" }'

limpiar; mkdir -p "$RAIZ/workers/nucleo"; printf '{ "name": "x" }\n' >"$RAIZ/workers/nucleo/wrangler.jsonc"
con_render "$FUERTE" env DESTINO="$TMP/llaves" bash .github/scripts/derivar-llaves-borde.sh
rm -rf "$RAIZ/workers/nucleo"
verificar 'ningún Worker puede llamarse nucleo' '[ $codigo = 1 ] && grep -q "reservado" <<<"$log"'

[ "$fallos" = 0 ] && echo 'Todas las pruebas pasaron.' || { echo "$fallos pruebas fallaron."; exit 1; }
