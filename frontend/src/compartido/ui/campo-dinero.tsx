import { useLayoutEffect, useReducer, useRef } from 'react';

import { Campo, type PropiedadesCampo } from './campo';
import { cifrasDe, cifrasPegadas, conMiles, posicionCon } from './dinero-escrito';

export interface PropiedadesCampoDinero extends Omit<
  PropiedadesCampo,
  'type' | 'inputMode' | 'value' | 'onChange' | 'onPaste' | 'prefijo' | 'accesorio'
> {
  /** Solo cifras, sin puntos: «120000». */
  readonly cifras: string;
  readonly alCambiar: (cifras: string) => void;
}

/**
 * Pesos enteros: teclado numérico y puntos de miles mientras se escribe, para ver de una mirada si faltó un
 * cero. El cursor se queda donde estaba aunque se corrija por la mitad.
 */
export function CampoDinero({ cifras, alCambiar, ...resto }: PropiedadesCampoDinero) {
  const cursor = useRef<{ campo: HTMLInputElement; derecha: number } | null>(null);
  // Borrar un punto no cambia las cifras: aun así hay que volver a pintar para acomodar el cursor.
  const [, repintar] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => {
    if (!cursor.current) return;
    const { campo, derecha } = cursor.current;
    cursor.current = null;
    const posicion = posicionCon(derecha, campo.value);
    campo.setSelectionRange(posicion, posicion);
  });
  return (
    <Campo
      autoComplete="off"
      {...resto}
      type="text"
      inputMode="numeric"
      prefijo="$"
      value={conMiles(cifras)}
      onChange={(evento) => {
        const campo = evento.target;
        const aLaDerecha = campo.value.slice(campo.selectionStart ?? campo.value.length);
        cursor.current = { campo, derecha: aLaDerecha.replace(/\D/g, '').length };
        repintar();
        alCambiar(cifrasDe(campo.value));
      }}
      onPaste={(evento) => {
        // Un precio pegado reemplaza el que había: mezclarlos daría otro número.
        evento.preventDefault();
        const pegadas = cifrasPegadas(evento.clipboardData.getData('text'));
        if (pegadas !== '') alCambiar(pegadas);
      }}
    />
  );
}
