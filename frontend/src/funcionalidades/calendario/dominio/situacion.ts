import type { Fecha } from '@gesthor/dominio';

import type { EstadiaCalendario } from './calendario';

/** Lo que dicen las fechas, su check-in (#98) y su check-out (#102). */
export const SITUACIONES = [
  'llega-hoy',
  'en-curso',
  'sin-check-in',
  'sale-hoy',
  'ya-salio',
  'por-llegar',
  'terminada',
] as const;
export type Situacion = (typeof SITUACIONES)[number];

export function situacionDe(
  {
    entrada,
    salida,
    alojado,
    yaSalio,
  }: Pick<EstadiaCalendario, 'entrada' | 'salida' | 'alojado' | 'yaSalio'>,
  hoy: Fecha,
): Situacion {
  if (yaSalio) return 'ya-salio';
  if (entrada > hoy) return 'por-llegar';
  if (entrada === hoy) return alojado ? 'en-curso' : 'llega-hoy';
  if (salida === hoy) return 'sale-hoy';
  if (salida < hoy) return 'terminada';
  return alojado ? 'en-curso' : 'sin-check-in';
}
