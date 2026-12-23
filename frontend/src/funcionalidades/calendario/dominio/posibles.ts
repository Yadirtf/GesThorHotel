import type { Fecha } from '@gesthor/dominio';

import type { Calendario, EstadiaCalendario, HabitacionCalendario } from './calendario';
import { vendibleDesde } from './hueco';

/**
 * A dónde se puede pasar esa reserva en esas noches: donde caben y, en lo que se ve, no hay nadie más. Primero las del
 * mismo tipo que la suya. De los días que no se ven responde la API.
 */
export function posiblesPara(
  { habitaciones, tipos, hoy }: Calendario,
  { reservaId, personas }: EstadiaCalendario,
  suya: HabitacionCalendario,
  /** La que se eligió: sigue en la lista aunque ya no se pueda, y la API dice por qué. */
  elegida: string,
  { entrada, salida }: { readonly entrada: Fecha; readonly salida: Fecha },
): readonly HabitacionCalendario[] {
  const capacidad = new Map(tipos.map((t) => [t.tipoId, t.capacidad]));
  const sirve = (h: HabitacionCalendario): boolean => {
    if (h.habitacionId === suya.habitacionId || h.habitacionId === elegida) return true;
    const desde = vendibleDesde(h, hoy);
    return (
      desde !== null &&
      desde <= entrada &&
      (capacidad.get(h.tipoId) ?? 0) >= personas &&
      h.estadias.every(
        (e) => e.reservaId === reservaId || e.salida <= entrada || e.entrada >= salida,
      )
    );
  };
  const delTipo = (h: HabitacionCalendario) => (h.tipoId === suya.tipoId ? 0 : 1);
  return habitaciones.filter(sirve).toSorted((a, b) => delTipo(a) - delTipo(b));
}
