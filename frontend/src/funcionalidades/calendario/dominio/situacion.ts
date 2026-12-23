import type { Fecha } from '@gesthor/dominio';

import type { EstadiaCalendario } from './calendario';

/** Lo que dicen las fechas. Si llegó de verdad lo dirá el check-in (#98). */
export const SITUACIONES = [
  'llega-hoy',
  'en-curso',
  'sale-hoy',
  'por-llegar',
  'terminada',
] as const;
export type Situacion = (typeof SITUACIONES)[number];

export function situacionDe(
  { entrada, salida }: Pick<EstadiaCalendario, 'entrada' | 'salida'>,
  hoy: Fecha,
): Situacion {
  if (entrada > hoy) return 'por-llegar';
  if (entrada === hoy) return 'llega-hoy';
  if (salida === hoy) return 'sale-hoy';
  return salida > hoy ? 'en-curso' : 'terminada';
}
