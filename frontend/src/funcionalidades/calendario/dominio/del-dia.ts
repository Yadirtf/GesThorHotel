import { diasEntre, type Fecha } from '@gesthor/dominio';

import type { Calendario, EstadiaCalendario, HabitacionCalendario } from './calendario';
import { type Hueco, porVender } from './hueco';

/** Una habitación un solo día: quién se va, quién duerme y, si nadie, hasta cuándo está libre. */
export interface HabitacionDelDia {
  readonly habitacion: HabitacionCalendario;
  readonly sale: EstadiaCalendario | null;
  readonly llega: EstadiaCalendario | null;
  readonly sigue: EstadiaCalendario | null;
  /** null si alguien duerme ahí esa noche. */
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
): HabitacionDelDia {
  const { estadias } = habitacion;
  const duerme = estadias.find((e) => e.entrada <= dia && e.salida > dia) ?? null;
  const proxima = estadias.find((e) => e.entrada > dia && e.entrada < hasta);
  const fin = proxima?.entrada ?? hasta;
  const vendible = porVender({ entrada: dia, salida: fin }, habitacion, hoy);
  return {
    habitacion,
    sale: estadias.find((e) => e.salida === dia) ?? null,
    llega: duerme?.entrada === dia ? duerme : null,
    sigue: duerme && duerme.entrada < dia ? duerme : null,
    libre: duerme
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
