import { type PointerEvent, useRef } from 'react';

import { type AlArrastrar, type Punto, useGesto } from './use-gesto';

const puntoDe = ({ clientX: x, clientY: y }: PointerEvent): Punto => ({ x, y });

/** Tomar, llevar y soltar con ratón o lápiz. Con el dedo no: ahí deslizar es bajar por la página. */
export function usePuntero<T>({
  tomar,
  ...alArrastrar
}: AlArrastrar<T> & {
  /** null: ahí no hay nada que arrastrar. */
  readonly tomar: (evento: PointerEvent<HTMLElement>) => T | null;
}) {
  const gesto = useGesto(alArrastrar);
  const recienArrastro = useRef(false);
  return {
    /** El clic que el navegador manda al soltar no es un toque. El del teclado (detail 0) siempre lo es. */
    fueArrastre: (detalle: number): boolean => {
      const fue = recienArrastro.current && detalle > 0;
      recienArrastro.current = false;
      return fue;
    },
    alPuntero: {
      onPointerDown: (evento: PointerEvent<HTMLElement>) => {
        recienArrastro.current = false;
        if (evento.pointerType === 'touch' || evento.button !== 0 || gesto.hay()) return;
        const que = tomar(evento);
        if (que !== null) gesto.tomar(que, evento.pointerId, puntoDe(evento));
      },
      onPointerMove: (evento: PointerEvent<HTMLElement>) => {
        if (!gesto.esDe(evento.pointerId) || !gesto.correr(puntoDe(evento))) return;
        recienArrastro.current = true;
        // Desde aquí sigue al puntero aunque salga de la cuadrícula.
        evento.currentTarget.setPointerCapture(evento.pointerId);
      },
      onPointerUp: (evento: PointerEvent<HTMLElement>) => {
        if (gesto.esDe(evento.pointerId)) gesto.terminar('soltar');
      },
      onPointerCancel: () => {
        gesto.terminar('dejar');
      },
    },
  };
}
