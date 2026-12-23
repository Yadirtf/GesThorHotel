import type { Fecha } from '@gesthor/dominio';
import { memo } from 'react';

import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import type { FilaCuadricula } from '../dominio/cuadricula';
import { CeldaCalendario } from './celda';

/** El nombre de la habitación y sus días. */
export const COLUMNAS_FILA = 'grid grid-cols-[8rem_minmax(0,1fr)]';
const MEDIOS = {
  7: 'grid-cols-14 bg-size-[calc(100%/7)_100%]',
  14: 'grid-cols-28 bg-size-[calc(100%/14)_100%]',
} as const;
export type DiasCuadricula = keyof typeof MEDIOS;

export interface PropiedadesFila {
  readonly fila: FilaCuadricula;
  /** La celda de esta fila que recibe el tabulador; null si es de otra. */
  readonly enfocada: number | null;
  readonly tipo: string;
  readonly dias: DiasCuadricula;
  readonly hoy: Fecha;
}

/** Con 200 habitaciones, moverse de una celda a otra solo vuelve a pintar las dos filas que cambian. */
export const FilaHabitacion = memo(function FilaHabitacion({
  fila: { habitacion, celdas, indice },
  enfocada,
  tipo,
  dias,
  hoy,
}: PropiedadesFila) {
  const { numero, estado } = habitacion;
  return (
    <div role="row" className={cn(COLUMNAS_FILA, 'border-t border-borde')}>
      <div role="rowheader" className="flex min-w-0 flex-col justify-center py-1 pr-2 pl-3">
        <span className="flex items-center gap-1.5 font-semibold tabular-nums">
          <span className="truncate">{numero}</span>
          {estado === 'fuera-de-servicio' ? (
            <Icono
              nombre="prohibido"
              className="size-4 text-peligro-texto"
              role="img"
              aria-hidden={false}
              aria-label="Fuera de servicio hoy"
            />
          ) : null}
        </span>
        <span className="truncate text-etiqueta text-texto-suave">
          {estado === null ? 'Ya no se vende' : tipo}
        </span>
      </div>
      <div
        role="none"
        data-dias={habitacion.habitacionId}
        className={cn(
          'grid min-h-(--altura-control) border-l border-borde bg-[linear-gradient(to_right,var(--borde)_1px,transparent_1px)]',
          MEDIOS[dias],
        )}
      >
        {celdas.map((celda, i) => (
          <CeldaCalendario
            key={celda.inicio}
            celda={celda}
            numero={numero}
            hoy={hoy}
            lugar={`${indice}:${i}`}
            conTabulador={enfocada === i}
          />
        ))}
      </div>
    </div>
  );
});
