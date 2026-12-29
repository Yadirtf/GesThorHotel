import type { Fecha } from '@gesthor/dominio';
import type { Reserva } from './reserva';

/** Por qué cambia de habitación. De una lista: escrito a mano podría traer datos de una persona. */
export const MOTIVOS_DE_CAMBIO = ['dano', 'lo-pidio', 'error-del-hotel'] as const;
export type MotivoDeCambio = (typeof MOTIVOS_DE_CAMBIO)[number];

/**
 * Qué impide pasarlo a otra habitación con el check-in hecho, o null (#103). Pasa desde hoy: a quien se va hoy no le
 * queda ninguna noche en la nueva.
 */
export function impideCambiarHabitacion(
  { cancelacion, llegada, cierre, salida }: Reserva,
  hoy: Fecha,
):
  | 'reserva.ya_cancelada'
  | 'reserva.sin_llegada'
  | 'reserva.ya_salio'
  | 'reserva.ya_termino'
  | 'reserva.sale_hoy'
  | null {
  if (cancelacion) return 'reserva.ya_cancelada';
  if (!llegada) return 'reserva.sin_llegada';
  if (cierre) return 'reserva.ya_salio';
  if (salida < hoy) return 'reserva.ya_termino';
  return salida === hoy ? 'reserva.sale_hoy' : null;
}
