import type { Fecha } from '@gesthor/dominio';

import type { Calendario, EstadiaCalendario, HabitacionCalendario } from './calendario';
import { desdeCuando } from './dejadas';
import { vendibleDesde } from './hueco';

interface Noches {
  readonly entrada: Fecha;
  readonly salida: Fecha;
}
export type MotivoNoCabe =
  'ocupada' | 'no-caben' | 'no-se-vende' | 'ya-empezo' | 'sin-check-in' | 'sale-hoy';

/** Por qué esa reserva no puede quedar ahí, según lo que se ve; null si se puede. En la suya ya caben. */
export function porQueNo(
  { tipos, hoy }: Pick<Calendario, 'tipos' | 'hoy'>,
  { reservaId, personas, entrada: antes, habitacionDesde, alojado }: EstadiaCalendario,
  habitacion: HabitacionCalendario,
  { entrada, salida }: Noches,
): MotivoNoCabe | null {
  const esSuya = habitacion.estadias.some((e) => e.reservaId === reservaId);
  if ((alojado || antes < hoy) && !esSuya) return 'ya-empezo';
  const desde = vendibleDesde(habitacion, hoy);
  // En la suya las noches que ya tenía se quedan, aunque hoy esté fuera de servicio.
  const primera = esSuya ? antes : (desde ?? salida);
  if ((desde === null && !esSuya) || (primera > entrada && (desde ?? salida) > entrada)) {
    return 'no-se-vende';
  }
  const capacidad = tipos.find((t) => t.tipoId === habitacion.tipoId)?.capacidad ?? 0;
  if (!esSuya && capacidad < personas) return 'no-caben';
  const otras = habitacion.estadias
    .filter((e) => e.reservaId !== reservaId)
    .map((e) => ({ entrada: desdeCuando(e), salida: e.salida }));
  // Antes de que pasara a la suya, ahí pudo dormir otra persona.
  const llega = (esSuya ? habitacionDesde : null) ?? entrada;
  const libre = [...otras, ...habitacion.apartadas].every(
    (e) => e.salida <= llega || e.entrada >= salida,
  );
  return libre ? null : 'ocupada';
}

/** Por qué quien ya empezó su estadía no puede pasar hoy a esa otra (#103); null si se puede. */
export function porQueNoPasa(
  calendario: Pick<Calendario, 'tipos' | 'hoy'>,
  estadia: EstadiaCalendario,
  nueva: HabitacionCalendario,
): MotivoNoCabe | null {
  if (!estadia.alojado) return 'sin-check-in';
  const { hoy } = calendario;
  if (estadia.salida <= hoy) return 'sale-hoy';
  // Lo que falta, como si llegara hoy.
  const loQueFalta = { ...estadia, entrada: hoy, alojado: false };
  return porQueNo(calendario, loQueFalta, nueva, loQueFalta);
}

/**
 * A dónde se puede pasar esa reserva en esas noches: donde caben y, en lo que se ve, no hay nadie más. Primero las del
 * mismo tipo que la suya. De los días que no se ven responde la API.
 */
export function posiblesPara(
  calendario: Calendario,
  estadia: EstadiaCalendario,
  suya: HabitacionCalendario,
  /** La que se eligió: sigue en la lista aunque ya no se pueda, y la API dice por qué. */
  elegida: string,
  noches: Noches,
): readonly HabitacionCalendario[] {
  const sirve = (h: HabitacionCalendario): boolean =>
    h.habitacionId === suya.habitacionId ||
    h.habitacionId === elegida ||
    porQueNo(calendario, estadia, h, noches) === null;
  const delTipo = (h: HabitacionCalendario) => (h.tipoId === suya.tipoId ? 0 : 1);
  return calendario.habitaciones.filter(sirve).toSorted((a, b) => delTipo(a) - delTipo(b));
}
