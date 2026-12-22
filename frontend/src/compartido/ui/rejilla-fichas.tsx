import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { Casilla, type PropiedadesCasilla } from './casilla';
import { cn } from './cn';

/** Rejilla de fichas cortas (habitaciones, amenidades): cuantas quepan por fila, sin deslizar de lado. */
export function RejillaFichas({
  etiqueta,
  children,
  className,
}: {
  readonly etiqueta: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <ul
      aria-label={etiqueta}
      className={cn('grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3', className)}
    >
      {children}
    </ul>
  );
}

export interface PropiedadesFichaBoton extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'type' | 'title'
> {
  readonly titulo: string;
  readonly detalle?: ReactNode;
  readonly insignia?: ReactNode;
  /** Atenúa la ficha (p. ej. una habitación inactiva) sin ocultar su texto. */
  readonly atenuada?: boolean;
}

/** Una ficha que se toca entera para abrir lo suyo. */
export function FichaBoton({
  titulo,
  detalle,
  insignia,
  atenuada = false,
  className,
  ...resto
}: PropiedadesFichaBoton) {
  return (
    <li className="flex min-w-0">
      <button
        type="button"
        className={cn(
          'flex w-full min-w-0 cursor-pointer flex-col items-start gap-1 rounded-tarjeta border border-borde bg-superficie p-3 text-left shadow-reposo transition-[border-color,box-shadow] duration-150 ease-salida hover:border-texto-suave hover:shadow-elevada',
          atenuada && 'bg-superficie-alterna',
          className,
        )}
        {...resto}
      >
        <span className="text-subtitulo font-semibold break-words tabular-nums">{titulo}</span>
        {detalle ? <span className="text-detalle text-texto-suave">{detalle}</span> : null}
        {insignia}
      </button>
    </li>
  );
}

/** Casilla con forma de ficha, para elegir varias de una lista corta. */
export function CasillaFicha({ className, ...resto }: PropiedadesCasilla) {
  return (
    <li className="flex min-w-0">
      <Casilla
        className={cn(
          'w-full border border-borde-control bg-superficie gap-2 px-2 py-2 sm:gap-3 sm:px-3 has-checked:border-primario has-checked:bg-superficie-alterna has-disabled:cursor-not-allowed has-disabled:opacity-60',
          className,
        )}
        {...resto}
      />
    </li>
  );
}
