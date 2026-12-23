import { diasEntre, type Fecha } from '@gesthor/dominio';
import type { Noches } from './noches';

/** Noches con un mínimo para quien entra en ellas: primera y última, ambas incluidas. */
export interface NochesConMinimo {
  readonly desde: Fecha;
  readonly hasta: Fecha;
  readonly minimo: number;
}

/**
 * El mínimo que esa estadía no cumple, o null (#79). Manda la noche de entrada y cuentan todas las noches, también las
 * de fuera de la temporada. A quien llega hoy o pasada la medianoche no se le exige: es mejor vender esa noche.
 */
export function minimaIncumplida(
  { entrada, salida }: Noches,
  hoy: Fecha,
  minimos: readonly NochesConMinimo[],
): number | null {
  if (entrada <= hoy) return null;
  const regla = minimos.find((m) => m.desde <= entrada && entrada <= m.hasta);
  return regla && diasEntre(entrada, salida) < regla.minimo ? regla.minimo : null;
}
