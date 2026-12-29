import { type Fecha, leerFecha } from '@gesthor/dominio';
import { type MouseEvent, useMemo, useRef } from 'react';

import { cn } from '@/compartido/ui/cn';

import type {
  ApartadaCalendario,
  Calendario,
  EstadiaCalendario,
  HabitacionCalendario,
} from '../dominio/calendario';
import { cuadriculaDe, type FilaCuadricula } from '../dominio/cuadricula';
import { diasDe } from '../dominio/ventana';
import { CabeceraDias } from './cabecera-dias';
import type { DiasCuadricula } from './fila-habitacion';
import { GrupoFilas } from './grupo-filas';
import { SombraArrastre } from './sombra-arrastre';
import { type AlSoltar, useArrastrar } from './use-arrastrar';
import { lugarDe, useFocoCuadricula } from './use-foco-cuadricula';

export interface AccionesCalendario {
  readonly alAbrir: (estadia: EstadiaCalendario, habitacion: HabitacionCalendario) => void;
  readonly alVerApartada: (apartada: ApartadaCalendario, habitacion: HabitacionCalendario) => void;
  readonly alReservar: (habitacion: HabitacionCalendario, noche: Fecha) => void;
  /** Para quien ya está en recepción: solo en la lista del día de hoy (#103). */
  readonly alRecibir: (habitacion: HabitacionCalendario) => void;
  readonly alSoltar: AlSoltar;
}

function alTocar(
  evento: MouseEvent,
  filas: readonly FilaCuadricula[],
  { alAbrir, alVerApartada, alReservar }: AccionesCalendario,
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
  if (celda.tipo === 'apartada') {
    alVerApartada(celda.apartada, fila.habitacion);
    return;
  }
  if (celda.tipo === 'dejada') {
    if (celda.ahora) alAbrir(celda.ahora.estadia, celda.ahora.habitacion);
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
  const { alPuntero, fueArrastre, arrastrando, enElAire, guardando } = useArrastrar(
    ...([referencia, calendario, filas, acciones.alSoltar] as const),
  );
  const tocar = (evento: MouseEvent) => {
    if (!fueArrastre(evento.detail)) alTocar(evento, filas, acciones);
  };
  return (
    <div
      ref={referencia}
      role="grid"
      aria-label="Reservas por habitación y día"
      tabIndex={-1}
      data-arrastrando={arrastrando || undefined}
      className={cn(
        'relative rounded-tarjeta border border-borde bg-superficie shadow-reposo',
        arrastrando && 'cursor-grabbing select-none [&_*]:cursor-grabbing',
      )}
      onClick={tocar}
      {...alPuntero}
      onKeyDown={alTeclear}
      onFocus={(evento) => {
        alEnfocar(evento.target);
      }}
    >
      <CabeceraDias dias={dias} hoy={hoy} />
      {grupos.map((grupo) => (
        <GrupoFilas
          key={grupo.id}
          {...{ grupo, enfocada, hoy }}
          tipos={nombres}
          dias={dias.length as DiasCuadricula}
        />
      ))}
      {enElAire ? (
        <SombraArrastre cuadricula={referencia} {...{ calendario, enElAire, guardando }} />
      ) : null}
    </div>
  );
}
