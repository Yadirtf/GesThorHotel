import { type RefObject, useLayoutEffect, useRef } from 'react';

import { cn } from '@/compartido/ui/cn';

import { franjaDe } from '../dominio/arrastre';
import type { Calendario } from '../dominio/calendario';
import type { MotivoNoCabe } from '../dominio/posibles';
import { atenuarReserva, colocar } from './medir-cuadricula';
import { fechasCortas } from './textos-calendario';
import type { EnElAire } from './use-arrastrar';

const POR_QUE_NO: Readonly<Record<MotivoNoCabe, string>> = {
  ocupada: 'Ocupada',
  'no-caben': 'No caben',
  'no-se-vende': 'No se vende',
  'ya-empezo': 'Ya empezó, solo se alarga',
  'sin-check-in': 'Falta su check-in',
  'sale-hoy': 'Se va hoy, alárgala',
};

function texto({ destino, motivo, pasa }: EnElAire, guardando: boolean): string {
  if (guardando) return 'Guardando…';
  if (motivo) return `${destino.habitacion.numero}: ${POR_QUE_NO[motivo].toLowerCase()}`;
  if (pasa) return `${destino.habitacion.numero} · desde hoy`;
  return `${destino.habitacion.numero} · ${fechasCortas(destino.entrada, destino.salida)}`;
}

/** Dónde quedaría la reserva que se lleva en la mano. Solo para quien arrastra: con el teclado está la pregunta. */
export function SombraArrastre({
  cuadricula,
  calendario,
  enElAire,
  guardando,
}: {
  readonly cuadricula: RefObject<HTMLElement | null>;
  readonly calendario: Calendario;
  readonly enElAire: EnElAire;
  readonly guardando: boolean;
}) {
  const sombra = useRef<HTMLDivElement>(null);
  const { destino, motivo } = enElAire;
  const { reservaId } = enElAire.estadia;
  const franja = franjaDe(destino, calendario);
  useLayoutEffect(() => atenuarReserva(reservaId), [reservaId]);
  useLayoutEffect(() => {
    if (!sombra.current || !cuadricula.current) return;
    const { habitacionId } = destino.habitacion;
    colocar(sombra.current, cuadricula.current, habitacionId, franja);
  });
  return (
    <div
      ref={sombra}
      aria-hidden
      data-sombra={motivo ?? 'libre'}
      className="pointer-events-none absolute top-0 left-0 z-5 py-1"
    >
      <div
        className={cn(
          'flex size-full items-center rounded-control border-2 border-dashed px-1.5 text-detalle font-semibold',
          motivo
            ? 'border-peligro-texto bg-peligro-fondo text-peligro-texto'
            : 'border-primario bg-superficie text-primario',
          // El texto puede ser más largo que la reserva: sale hacia el lado donde hay espacio.
          franja.inicio > 0.5 && 'justify-end',
        )}
      >
        <span className="rounded-control bg-inherit whitespace-nowrap">
          {texto(enElAire, guardando)}
        </span>
      </div>
    </div>
  );
}
