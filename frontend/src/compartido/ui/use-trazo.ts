import { type PointerEvent, useRef, useState } from 'react';

import {
  alRecuadro,
  empezarTrazo,
  type Punto,
  seguirTrazo,
  seVeFirma,
  type Trazos,
} from '../dominio/trazos';

const enElRecuadro = (
  { currentTarget }: PointerEvent<SVGSVGElement>,
  { clientX, clientY }: Pick<MouseEvent, 'clientX' | 'clientY'>,
): Punto => alRecuadro({ x: clientX, y: clientY }, currentTarget.getBoundingClientRect());

/** Al firmar rápido, el navegador junta varios movimientos en uno: sin ellos las curvas salen quebradas. */
const movimientos = ({ nativeEvent }: PointerEvent): readonly globalThis.PointerEvent[] => {
  const juntos = 'getCoalescedEvents' in nativeEvent ? nativeEvent.getCoalescedEvents() : [];
  return juntos.length > 0 ? juntos : [nativeEvent];
};

/** Dibujar con un solo dedo, lápiz o ratón. La palma u otro dedo que toque después no cuenta. */
export function useTrazo() {
  const [trazos, setTrazos] = useState<Trazos>([]);
  const dedo = useRef<number | null>(null);
  const soltar = ({ pointerId }: PointerEvent) => {
    // Si el sistema corta el gesto, lo dibujado se queda.
    if (dedo.current === pointerId) dedo.current = null;
  };
  return {
    trazos,
    seVe: seVeFirma(trazos),
    borrar: () => {
      dedo.current = null;
      setTrazos([]);
    },
    gestos: {
      onPointerDown: (evento: PointerEvent<SVGSVGElement>) => {
        if (dedo.current !== null || evento.button !== 0) return;
        dedo.current = evento.pointerId;
        evento.currentTarget.setPointerCapture(evento.pointerId);
        const punto = enElRecuadro(evento, evento);
        setTrazos((previos) => empezarTrazo(previos, punto));
      },
      onPointerMove: (evento: PointerEvent<SVGSVGElement>) => {
        if (dedo.current !== evento.pointerId) return;
        const puntos = movimientos(evento).map((m) => enElRecuadro(evento, m));
        setTrazos((previos) => puntos.reduce(seguirTrazo, previos));
      },
      onPointerUp: soltar,
      onPointerCancel: soltar,
    },
  };
}
export type TrazoEnCurso = ReturnType<typeof useTrazo>;
