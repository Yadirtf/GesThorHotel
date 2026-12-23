import { type KeyboardEvent, type RefObject, useState } from 'react';

import { type FilaCuadricula, mover, type Posicion, primera } from '../dominio/cuadricula';

/** Qué celda se tocó, si el evento salió de una. */
export function lugarDe(destino: EventTarget): Posicion | null {
  const boton = destino instanceof Element ? destino.closest<HTMLElement>('[data-lugar]') : null;
  const [fila, celda] = (boton?.dataset.lugar ?? '').split(':').map(Number);
  return fila === undefined || celda === undefined ? null : { fila, celda };
}

/** Un solo alto para el tabulador en toda la cuadrícula; adentro se anda con las flechas, Inicio y Fin. */
export function useFocoCuadricula(
  referencia: RefObject<HTMLElement | null>,
  filas: readonly FilaCuadricula[],
) {
  const [elegida, setElegida] = useState<Posicion | null>(null);
  const sigue = elegida && (filas[elegida.fila]?.celdas[elegida.celda]?.tipo ?? 'nada') !== 'nada';
  return {
    enfocada: sigue ? elegida : primera(filas),
    alEnfocar: (destino: EventTarget) => {
      const lugar = lugarDe(destino);
      if (lugar) setElegida(lugar);
    },
    alTeclear: (evento: KeyboardEvent) => {
      const desde = lugarDe(evento.target);
      const nueva = desde && mover(filas, desde, evento.key);
      if (!nueva) return;
      evento.preventDefault();
      referencia.current
        ?.querySelector<HTMLElement>(`[data-lugar="${nueva.fila}:${nueva.celda}"]`)
        ?.focus();
    },
  };
}
