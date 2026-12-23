import { useEffect } from 'react';

import { idFicha } from './ficha-limpieza';

export interface Buscada {
  readonly habitacionId: string;
  /** Distinta en cada búsqueda, aunque se elija la misma. */
  readonly vez: string;
}

/** Lleva a la habitación elegida en el buscador, sin abrirla: abrirla está a un toque de cambiarle el estado. */
export function useIrALaBuscada(buscada: Buscada | null): void {
  const { habitacionId, vez } = buscada ?? {};
  useEffect(() => {
    const ficha = habitacionId && document.getElementById(idFicha(habitacionId));
    if (!ficha) return;
    ficha.focus({ preventScroll: true });
    ficha.scrollIntoView({ block: 'center' });
  }, [habitacionId, vez]);
}
