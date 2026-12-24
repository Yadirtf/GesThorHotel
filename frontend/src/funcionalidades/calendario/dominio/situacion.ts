import type { Fecha } from '@gesthor/dominio';

import type { EstadiaCalendario } from './calendario';

/** Lo que dicen las fechas y su check-in (#98). */
export const SITUACIONES = [
  'llega-hoy',
  'en-curso',
  'sin-check-in',
  'sale-hoy',
  'por-llegar',
  'terminada',
] as const;
export type Situacion = (typeof SITUACIONES)[number];

export function situacionDe(
  { entrada, salida, alojado }: Pick<EstadiaCalendario, 'entrada' | 'salida' | 'alojado'>,
  hoy: Fecha,
): Situacion {
  if (entrada > hoy) return 'por-llegar';
  if (entrada === hoy) return alojado ? 'en-curso' : 'llega-hoy';
  if (salida === hoy) return 'sale-hoy';
  if (salida < hoy) return 'terminada';
  return alojado ? 'en-curso' : 'sin-check-in';
}
