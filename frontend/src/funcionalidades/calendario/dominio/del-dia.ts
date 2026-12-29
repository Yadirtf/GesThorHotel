import { diasEntre, type Fecha } from '@gesthor/dominio';

import type {
  ApartadaCalendario,
  Calendario,
  EstadiaCalendario,
  HabitacionCalendario,
} from './calendario';
import { desdeCuando, type DondeEsta, type EstadiaEnHabitacion } from './dejadas';
import { type Hueco, porVender } from './hueco';

/** Una habitación un solo día: quién se va, quién duerme y, si nadie, hasta cuándo está libre. */
export interface HabitacionDelDia {
  readonly habitacion: HabitacionCalendario;
  readonly sale: EstadiaCalendario | null;
  readonly llega: EstadiaCalendario | null;
  readonly sigue: EstadiaCalendario | null;
  /** Guardada para un grupo esa noche, sin vender. */
  readonly apartada: ApartadaCalendario | null;
  /** Alguien durmió ahí esa noche y ya está en otra; `ahora` es null si no está en lo que se ve. */
  readonly dejada: { readonly ahora: EstadiaEnHabitacion | null } | null;
  /** null si alguien duerme ahí esa noche o está apartada. */
  readonly libre: {
    readonly hasta: Fecha;
    readonly noches: number;
    /** Nadie más llega en lo que se ve. */
    readonly oMas: boolean;
    /** null: esa noche ya no se puede vender. */
    readonly porVender: Hueco | null;
  } | null;
}

export function delDia(
  habitacion: HabitacionCalendario,
  { desde: dia, hasta, hoy }: Pick<Calendario, 'desde' | 'hasta' | 'hoy'>,
  donde: DondeEsta,
): HabitacionDelDia {
  const { estadias, apartadas, dejadas } = habitacion;
  const esaNoche = (desde: Fecha, salida: Fecha) => desde <= dia && salida > dia;
  const duerme = estadias.find((e) => esaNoche(desdeCuando(e), e.salida)) ?? null;
  const apartada = apartadas.find((a) => esaNoche(a.entrada, a.salida)) ?? null;
  const dejada = dejadas.find((d) => esaNoche(d.desde, d.hasta)) ?? null;
  const [proxima] = [
    ...estadias.map(desdeCuando),
    ...apartadas.map((a) => a.entrada),
    ...dejadas.map((d) => d.desde),
  ]
    .filter((entrada) => entrada > dia && entrada < hasta)
    .toSorted();
  const fin = proxima ?? hasta;
  const vendible = porVender({ entrada: dia, salida: fin }, habitacion, hoy);
  return {
    habitacion,
    sale: estadias.find((e) => e.salida === dia) ?? null,
    llega: duerme?.entrada === dia ? duerme : null,
    sigue: duerme && duerme.entrada < dia ? duerme : null,
    apartada,
    dejada: dejada && { ahora: donde.get(dejada.reservaId) ?? null },
    libre:
      duerme || apartada || dejada
        ? null
        : {
            ...{ hasta: fin, noches: diasEntre(dia, fin), oMas: !proxima },
            porVender: vendible?.entrada === dia ? vendible : null,
          },
  };
}

export const FILTROS_DIA = ['todas', 'llegan', 'salen', 'libres'] as const;
export type FiltroDia = (typeof FILTROS_DIA)[number];

export function cumple({ llega, sale, libre }: HabitacionDelDia, filtro: FiltroDia): boolean {
  switch (filtro) {
    case 'todas':
      return true;
    case 'llegan':
      return llega !== null;
    case 'salen':
      return sale !== null;
    case 'libres':
      return libre !== null && libre.porVender !== null;
  }
}
