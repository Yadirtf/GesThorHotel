import { type Fecha, leerFecha } from '@gesthor/dominio';
import { type MouseEvent, useMemo, useRef } from 'react';

import type { Calendario, EstadiaCalendario, HabitacionCalendario } from '../dominio/calendario';
import { cuadriculaDe, type FilaCuadricula } from '../dominio/cuadricula';
import { diasDe } from '../dominio/ventana';
import { CabeceraDias } from './cabecera-dias';
import { type DiasCuadricula, FilaHabitacion } from './fila-habitacion';
import { lugarDe, useFocoCuadricula } from './use-foco-cuadricula';

export interface AccionesCalendario {
  readonly alAbrir: (estadia: EstadiaCalendario, habitacion: HabitacionCalendario) => void;
  readonly alReservar: (habitacion: HabitacionCalendario, noche: Fecha) => void;
}

function alTocar(
  evento: MouseEvent,
  filas: readonly FilaCuadricula[],
  { alAbrir, alReservar }: AccionesCalendario,
): void {
  const lugar = lugarDe(evento.target);
  if (!lugar) return;
  const fila = filas[lugar.fila];
  const celda = fila?.celdas[lugar.celda];
  if (!celda || celda.tipo === 'nada') return;
  if (celda.tipo === 'estadia') {
    alAbrir(celda.estadia, fila.habitacion);
    return;
  }
  // Con el teclado no hay una noche tocada: es la primera libre.
  const tocada = (evento.target as Element).closest('[data-noche]')?.getAttribute('data-noche');
  alReservar(fila.habitacion, leerFecha(tocada ?? '') ?? celda.hueco.entrada);
}

/** Habitaciones por fila y días por columna: cada reserva va de la mitad del día en que llega a la del que sale. */
export function Cuadricula({
  calendario,
  por,
  ...acciones
}: AccionesCalendario & {
  readonly calendario: Calendario;
  readonly por: 'piso' | 'tipo';
}) {
  const { desde, hasta, hoy, tipos } = calendario;
  const referencia = useRef<HTMLDivElement>(null);
  const grupos = useMemo(() => cuadriculaDe(calendario, por), [calendario, por]);
  const filas = useMemo(() => grupos.flatMap((g) => g.filas), [grupos]);
  const dias = useMemo(() => diasDe(desde, hasta), [desde, hasta]);
  const nombres = useMemo(() => new Map(tipos.map((t) => [t.tipoId, t.nombre])), [tipos]);
  const { enfocada, alEnfocar, alTeclear } = useFocoCuadricula(referencia, filas);
  const tocar = (evento: MouseEvent) => {
    alTocar(evento, filas, acciones);
  };
  return (
    <div
      ref={referencia}
      role="grid"
      aria-label="Reservas por habitación y día"
      tabIndex={-1}
      className="rounded-tarjeta border border-borde bg-superficie shadow-reposo"
      onClick={tocar}
      onKeyDown={alTeclear}
      onFocus={(evento) => {
        alEnfocar(evento.target);
      }}
    >
      <CabeceraDias dias={dias} hoy={hoy} />
      {grupos.map((grupo) => (
        <div
          key={grupo.id}
          role="rowgroup"
          aria-label={grupo.nombre}
          className="[contain-intrinsic-size:auto_30rem] [content-visibility:auto]"
        >
          <div role="row" className="border-t border-borde bg-superficie-alterna first:border-t-0">
            <div role="rowheader" className="px-3 py-1.5 text-detalle font-semibold">
              {grupo.nombre}
            </div>
          </div>
          {grupo.filas.map((fila) => (
            <FilaHabitacion
              key={fila.habitacion.habitacionId}
              fila={fila}
              enfocada={enfocada?.fila === fila.indice ? enfocada.celda : null}
              tipo={nombres.get(fila.habitacion.tipoId) ?? ''}
              dias={dias.length as DiasCuadricula}
              hoy={hoy}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
