import { type Fecha, sumarDias } from '@gesthor/dominio';

import type { HabitacionCalendario } from './calendario';

/** Noches seguidas en que la habitación está libre. */
export interface Hueco {
  readonly entrada: Fecha;
  /** Ese día ya la ocupa otra persona, o se acaba lo que se ve. */
  readonly salida: Fecha;
}

/**
 * Desde qué noche se le puede vender: nunca una que ya pasó, ni la de hoy si está fuera de servicio (ADR-0018). null:
 * ya no se vende.
 */
export function vendibleDesde({ estado }: HabitacionCalendario, hoy: Fecha): Fecha | null {
  if (estado === null) return null;
  return estado === 'fuera-de-servicio' ? sumarDias(hoy, 1) : hoy;
}

/** La parte del hueco que todavía se puede vender. */
export function porVender(
  { entrada, salida }: Hueco,
  habitacion: HabitacionCalendario,
  hoy: Fecha,
): Hueco | null {
  const desde = vendibleDesde(habitacion, hoy);
  if (desde === null || desde >= salida) return null;
  return { entrada: entrada > desde ? entrada : desde, salida };
}
