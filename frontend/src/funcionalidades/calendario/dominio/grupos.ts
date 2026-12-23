import type { Calendario, HabitacionCalendario } from './calendario';

export interface GrupoHabitaciones {
  readonly id: string;
  readonly nombre: string;
  readonly habitaciones: readonly HabitacionCalendario[];
}

/** Las habitaciones por piso o por tipo, en el orden de la API. Un grupo sin habitaciones no sale. */
export function agrupar(
  { pisos, tipos, habitaciones }: Pick<Calendario, 'pisos' | 'tipos' | 'habitaciones'>,
  por: 'piso' | 'tipo',
): readonly GrupoHabitaciones[] {
  const grupos =
    por === 'tipo'
      ? tipos.map(({ tipoId, nombre }) => ({ id: tipoId, nombre }))
      : pisos.map(({ pisoId, nombre }) => ({ id: pisoId, nombre }));
  const conocidos = new Set(grupos.map(({ id }) => id));
  const grupoDe = (h: HabitacionCalendario) => (por === 'tipo' ? h.tipoId : h.pisoId);
  const con = grupos
    .map((g) => ({ ...g, habitaciones: habitaciones.filter((h) => grupoDe(h) === g.id) }))
    .filter((g) => g.habitaciones.length > 0);
  const sueltas = habitaciones.filter((h) => !conocidos.has(grupoDe(h) ?? ''));
  if (sueltas.length === 0) return con;
  const nombre = con.length > 0 ? 'Sin piso' : 'Todas las habitaciones';
  return [...con, { id: 'sueltas', nombre, habitaciones: sueltas }];
}
