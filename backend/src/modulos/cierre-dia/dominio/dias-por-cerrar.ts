import { type Fecha, sumarDias } from '@gesthor/dominio';

/** Días seguidos, los dos incluidos. */
export interface DiasPorCerrar {
  readonly desde: Fecha;
  readonly hasta: Fecha;
}

/** Un año de una vez: quien dejó de cerrar mucho tiempo se pone al día en pocos pasos. */
export const MAXIMO_DIAS = 366;

/**
 * Los días que ya terminaron y nadie ha cerrado. `desde` es la fecha hotelera de la sede: solo avanza al cerrar. Quien
 * nunca ha cerrado empieza por la última noche. `noche`: la que está corriendo. null: está al día.
 */
export function diasPorCerrar(ultimo: Fecha | null, noche: Fecha): DiasPorCerrar | null {
  const anoche = sumarDias(noche, -1);
  const desde = ultimo === null ? anoche : sumarDias(ultimo, 1);
  if (desde > anoche) return null;
  const tope = sumarDias(desde, MAXIMO_DIAS - 1);
  return { desde, hasta: tope < anoche ? tope : anoche };
}
