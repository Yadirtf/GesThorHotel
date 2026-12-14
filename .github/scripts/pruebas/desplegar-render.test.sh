#!/usr/bin/env bash
# Prueba desplegar-render.sh contra un Render falso: creado (201), en cola (202 sin cuerpo), fallido,
# sin rastro del commit y entradas inválidas. Uso: bash .github/scripts/pruebas/desplegar-render.test.sh
set -uo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$DIR/../desplegar-render.sh"
export SHA=0123456789abcdef0123456789abcdef01234567 RENDER_API_KEY=llave-falsa SERVICIO=srv-prueba ESPERA=0 INTENTOS=5
fallos=0

caso() { # nombre escenario salida_esperada texto_esperado
  local salida_fifo puerto log codigo
  salida_fifo=$(mktemp -u); mkfifo "$salida_fifo"
  ESCENARIO=$2 python3 -I "$DIR/render-falso.py" >"$salida_fifo" & local pid=$!
  read -r puerto <"$salida_fifo"; rm -f "$salida_fifo"
  log=$(RENDER_API="${RENDER_API:-http://127.0.0.1:$puerto/v1}" bash "$SCRIPT" 2>&1); codigo=$?
  kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
  if [ "$codigo" = "$3" ] && grep -q -- "$4" <<<"$log"; then
    echo "ok   $1"
  else
    echo "FALLA $1 (salida $codigo, esperaba $3 con «$4»)"; echo "$log" | sed 's/^/      /'; fallos=$((fallos + 1))
  fi
}

caso 'despliegue creado queda en línea' creado 0 'API en línea'
caso 'despliegue en cola se encuentra por commit' en_cola 0 'Despliegue dep-abc123 del commit'
caso 'relanzar un commit ya desplegado sigue el despliegue nuevo' relanzado 0 'Despliegue dep-abc123 del commit'
caso 'despliegue que falla en Render falla el paso' fallido 1 'build_failed'
caso 'commit que nunca aparece falla con mensaje claro' sin_rastro 1 'No encontré en Render'
SERVICIO='srv-x;rm' caso 'servicio con formato inválido se rechaza' creado 1 'formato srv-'
RENDER_API=https://atacante.example/v1 caso 'la llave no viaja a otro destino' creado 1 'Render falso local'
SHA=main caso 'commit que no es SHA completo se rechaza' creado 1 'SHA completo'

[ "$fallos" = 0 ] && echo 'Todas las pruebas pasaron.' || { echo "$fallos pruebas fallaron."; exit 1; }
