import type { Fecha } from '@gesthor/dominio';

import type { Calendario, EstadiaCalendario, HabitacionCalendario } from './calendario';

/** Una reserva y la habitación donde está ahora. */
export interface EstadiaEnHabitacion {
  readonly estadia: EstadiaCalendario;
  readonly habitacion: HabitacionCalendario;
}
/** Por reserva, dónde está ahora quien pasó de una habitación a otra. */
export type DondeEsta = ReadonlyMap<string, EstadiaEnHabitacion>;

export const dondeEsta = ({ habitaciones }: Pick<Calendario, 'habitaciones'>): DondeEsta =>
  new Map(
    habitaciones.flatMap((habitacion) =>
      habitacion.estadias
        .filter((e) => e.habitacionDesde !== null)
        .map((estadia) => [estadia.reservaId, { estadia, habitacion }] as const),
    ),
  );

/** Dónde durmió antes esa reserva y hasta qué día, según lo que se ve. */
export const dondeEstuvo = (
  { habitaciones }: Pick<Calendario, 'habitaciones'>,
  reservaId: string,
): readonly { readonly numero: string; readonly hasta: Fecha }[] =>
  habitaciones
    .flatMap(({ numero, dejadas }) =>
      dejadas.filter((d) => d.reservaId === reservaId).map(({ hasta }) => ({ numero, hasta })),
    )
    .toSorted((a, b) => (a.hasta < b.hasta ? -1 : 1));

/** Desde qué noche está en la habitación donde se ve. */
export const desdeCuando = ({
  entrada,
  habitacionDesde,
}: Pick<EstadiaCalendario, 'entrada' | 'habitacionDesde'>): Fecha => habitacionDesde ?? entrada;
