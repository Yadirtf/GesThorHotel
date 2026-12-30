import { useEffect, useLayoutEffect } from 'react';

import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import { useSoporte, useVisita } from './contexto-soporte';
import { useMinutos } from './use-minutos';

const POCOS_MINUTOS = 5;
/** Cuándo se avisa a quien no está mirando la franja. */
const AVISAR_A_LOS = [POCOS_MINUTOS, 1];

/** Arriba de todo mientras se mira un hotel: de quién es lo que se ve, cuánto queda y cómo salir (#118). */
export function FranjaSoporte() {
  const visita = useVisita();
  return visita ? <Franja hotel={visita.hotel} hasta={visita.hasta} /> : null;
}

function Franja({ hotel, hasta }: { readonly hotel: string; readonly hasta: number }) {
  const { terminar } = useSoporte();
  const minutos = useMinutos(hasta);
  const pocos = minutos <= POCOS_MINUTOS;
  useEffect(() => {
    if (minutos === 0) terminar('tiempo');
  }, [minutos, terminar]);
  // La barra es más alta: lo que se pega debajo de ella lee esa medida (forma.css).
  useLayoutEffect(() => {
    document.documentElement.dataset.soporte = 'si';
    return () => {
      delete document.documentElement.dataset.soporte;
    };
  }, []);
  return (
    <div
      role="region"
      aria-label="Acceso de soporte"
      className={cn(
        'flex h-(--alto-franja) items-center gap-3 px-3 sm:px-6',
        pocos
          ? 'bg-advertencia-texto text-advertencia-fondo'
          : 'border-b-2 border-primario bg-marca text-sobre-marca',
      )}
    >
      <Icono nombre={pocos ? 'reloj' : 'ojo'} className="shrink-0" />
      <p className="flex min-w-0 flex-1 flex-col text-detalle leading-tight sm:flex-row sm:gap-2">
        <strong className="truncate font-semibold">{hotel}</strong>
        <span className="truncate tabular-nums">
          <span className="max-sm:hidden" aria-hidden="true">
            ·{' '}
          </span>
          {/* En lo más angosto pesa más cuánto queda. */}
          <span className="max-[28rem]:hidden">Solo lectura · </span>
          {minutos <= 1 ? 'Menos de 1 min' : `Quedan ${minutos} min`}
        </span>
      </p>
      <button
        type="button"
        aria-label={`Salir de ${hotel} y volver a la consola`}
        onClick={() => {
          terminar('salio');
        }}
        className="inline-flex min-h-(--altura-control) shrink-0 items-center gap-2 rounded-control border border-current px-(--relleno-control) text-(length:--texto-control) font-semibold transition-colors duration-150 hover:bg-current/10 focus-visible:outline-current"
      >
        <Icono nombre="salir" className="shrink-0 max-[24rem]:hidden" />
        Salir
      </button>
      <p role="status" className="sr-only">
        {AVISAR_A_LOS.includes(minutos)
          ? `${minutos === 1 ? 'Queda 1 minuto' : `Quedan ${minutos} minutos`} para mirar ${hotel}`
          : ''}
      </p>
    </div>
  );
}
