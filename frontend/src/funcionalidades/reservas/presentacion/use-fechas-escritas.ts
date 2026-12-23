import { useRef } from 'react';

import { type FechasEscritas, moverEntrada } from '../dominio/estadia';

/** Escribir en los dos campos de fecha: mover la entrada conserva las noches aunque se borre y se vuelva a escribir. */
export function useFechasEscritas(escritas: FechasEscritas) {
  const noches = useRef<number | null>(null);
  return {
    conEntrada: (nueva: string): FechasEscritas => {
      const { noches: quedan, entrada, salida } = moverEntrada(escritas, nueva, noches.current);
      noches.current = quedan;
      return { entrada, salida };
    },
    /** La salida que se elige a mano manda sobre las noches que había. */
    conSalida: (salida: string): Pick<FechasEscritas, 'salida'> => {
      noches.current = null;
      return { salida };
    },
  };
}
