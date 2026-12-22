import type { Resultado } from '@gesthor/dominio';

import type { Borrador } from './borrador';
import type { ErrorReservas, Pedido, Rechazo, Reserva } from './reserva';

/**
 * Una reserva pedida que la API aún no confirma, o la respuesta que dio. Mientras no se confirme no se da por hecha:
 * sin internet no se vende una habitación.
 */
export interface Envio {
  readonly pedido: Pedido;
  /** Con qué se pidió, para retomarla si la API la rechaza. */
  readonly borrador: Borrador;
  /** Nombre del tipo de habitación. */
  readonly tipo: string;
  /** Cuántas veces se pidió sin saber qué pasó. */
  readonly fallidos: number;
  readonly estado:
    | { readonly fase: 'enviando' }
    | { readonly fase: 'sin-respuesta' }
    | { readonly fase: 'rechazada'; readonly rechazo: Rechazo }
    | { readonly fase: 'quedo'; readonly reserva: Reserva };
}

export const nuevoEnvio = (pedido: Pedido, borrador: Borrador, tipo: string): Envio => ({
  pedido,
  borrador,
  tipo,
  fallidos: 0,
  estado: { fase: 'enviando' },
});

/** La API los da antes de buscar si la reserva ya existía. */
const SIN_MIRAR: ReadonlySet<Rechazo> = new Set(['sin-permiso', 'datos']);
/** Con estos la reserva quedó, o pudo quedar: no se puede decir que no. */
const PUDO_QUEDAR: ReadonlySet<Rechazo> = new Set(['id-en-uso', 'incierta']);
export const pudoQuedar = (rechazo: Rechazo): boolean => PUDO_QUEDAR.has(rechazo);

/** Lo que cambia con la respuesta. Sin una clara, la reserva pudo quedar: se repite la misma. */
export function alResponder(envio: Envio, r: Resultado<Reserva, ErrorReservas>): Envio {
  if (r.ok) return { ...envio, estado: { fase: 'quedo', reserva: r.valor } };
  if (r.error.tipo === 'rechazada') {
    const { rechazo } = r.error;
    const incierta = envio.fallidos > 0 && SIN_MIRAR.has(rechazo);
    return { ...envio, estado: { fase: 'rechazada', rechazo: incierta ? 'incierta' : rechazo } };
  }
  return { ...envio, fallidos: envio.fallidos + 1, estado: { fase: 'sin-respuesta' } };
}

const ESPERAS_MS = [2_000, 5_000, 15_000];
const DESPUES_MS = 60_000;
/** Cuánto esperar para volver a intentarlo sola, cada vez más espaciado; null: no hay nada que reintentar. */
export const esperaDe = ({ estado, fallidos }: Envio): number | null =>
  estado.fase === 'sin-respuesta' ? (ESPERAS_MS[fallidos - 1] ?? DESPUES_MS) : null;

export const reintentar = (envio: Envio): Envio =>
  envio.estado.fase === 'sin-respuesta' ? { ...envio, estado: { fase: 'enviando' } } : envio;

/** Lo que se ve. Un reintento no parpadea: hasta tener respuesta sigue sin confirmar. */
export type Vista = 'confirmando' | 'sin-confirmar' | 'rechazada' | 'quedo';
export function vistaDe({ estado, fallidos }: Envio): Vista {
  if (estado.fase === 'rechazada' || estado.fase === 'quedo') return estado.fase;
  return fallidos === 0 ? 'confirmando' : 'sin-confirmar';
}

/** Si la respuesta aún puede cambiar: salir ahora es quedarse sin saberla. */
export const enEspera = (envio: Envio): boolean =>
  envio.estado.fase === 'enviando' || envio.estado.fase === 'sin-respuesta';
