import { diasEntre, type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

import type { RechazoGrupo } from './grupo';
import type { Estadia } from './reserva';

/** Los mismos topes que aplica la API. */
export const MAXIMO_APARTADAS = 50;
export const MAXIMO_NOCHES_APARTADAS = 31;
const DIAS_DE_MARGEN = 7;

/** Habitaciones guardadas para un grupo sin venderlas: después de `hasta` vuelven solas a la venta (#93). */
export interface Apartadas extends Estadia {
  readonly bloqueoId: string;
  /** El último día en que siguen apartadas. */
  readonly hasta: Fecha;
  /** Las que faltan por confirmar, por tipo. */
  readonly habitaciones: readonly {
    readonly tipoId: string;
    readonly tipo: string;
    readonly cuantas: number;
  }[];
}

export const cuantasApartadas = ({
  habitaciones,
}: {
  readonly habitaciones: readonly { readonly cuantas: number }[];
}): number => habitaciones.reduce((suma, { cuantas }) => suma + cuantas, 0);

/** Todas o ninguna. Repetir el mismo pedido no aparta dos veces. */
export interface PedidoApartar extends Estadia {
  readonly bloqueoId: string;
  readonly grupoId: string;
  /** Sin este campo, el grupo ya existe. null: no autorizó sus datos, o responde una empresa. */
  readonly responsableId?: string | null;
  readonly companiaId?: string;
  readonly hasta: Fecha;
  readonly habitaciones: readonly { readonly tipoId: string; readonly cuantas: number }[];
}

export type RechazoApartar =
  RechazoGrupo | 'cambio-entretanto' | 'tope-apartadas-grupo' | 'tope-apartadas-sede' | 'plazo';

/** Con `muy-seguido` este intento no cambió nada; con los otros dos no se sabe. */
export type ErrorApartar =
  | { readonly tipo: 'sin-conexion' | 'inesperado' | 'muy-seguido' }
  | { readonly tipo: 'rechazada'; readonly rechazo: RechazoApartar };

/** Una semana antes de que lleguen, para alcanzar a venderlas si no confirman; si falta menos, hoy. */
export function plazoPropuesto(entrada: Fecha, hoy: Fecha): Fecha {
  const propuesto = sumarDias(entrada, -DIAS_DE_MARGEN);
  return propuesto > hoy ? propuesto : hoy;
}

/** Por qué no se puede apartar hasta ese día; null si se puede. */
export function errorPlazo(escrita: string, entrada: Fecha, hoy: Fecha): string | null {
  const hasta = leerFecha(escrita);
  if (!hasta) return 'Elige hasta cuándo se apartan.';
  if (hasta < hoy) return 'Ese día ya pasó. Elige hoy u otro después.';
  return hasta > entrada ? 'Puede ser hasta el día en que llegan, no después.' : null;
}

/** Por qué no se pueden apartar esas noches, además de lo que ya no se puede reservar. */
export function errorNochesApartadas(
  { entrada, salida }: Estadia,
  hoy: Fecha,
): Partial<Readonly<Record<'entrada' | 'salida', string>>> {
  if (entrada < hoy) return { entrada: 'Se aparta de hoy en adelante.' };
  return diasEntre(entrada, salida) > MAXIMO_NOCHES_APARTADAS
    ? { salida: `Se pueden apartar hasta ${MAXIMO_NOCHES_APARTADAS} noches.` }
    : {};
}
