import type { Dinero } from '@gesthor/dominio';

export interface SedeContratada {
  /** null en las órdenes viejas, que no decían de qué sede eran. */
  readonly sedeId: string | null;
  readonly habitaciones: number;
  /** Lo que se sumó al plan. */
  readonly modulos: readonly string[];
}

export interface Orden {
  readonly ordenId: string;
  readonly planId: string;
  readonly planNombre: string;
  readonly sedes: readonly SedeContratada[];
  readonly subtotal: Dinero;
  readonly iva: Dinero;
  readonly total: Dinero;
  readonly estado: 'pendiente' | 'pagada' | 'anulada';
  /** Con las llaves de prueba no se mueve dinero ni se activa nada. */
  readonly modo: 'prueba' | 'real' | null;
  /** Los días que cubre. null: no activó ningún plan. */
  readonly vigencia: { readonly desde: string; readonly ultimoDia: string } | null;
  /** Lo que dijo Wompi al rechazar el pago. */
  readonly motivoRechazo: string | null;
  readonly pago: {
    readonly referencia: string;
    readonly estado: 'creado' | 'pendiente' | 'rechazado' | 'aprobado' | 'anulado';
  } | null;
}

export type ErrorPago =
  | 'sin-conexion'
  | 'sin-permiso'
  | 'cerrado'
  | 'precio-cambio'
  | 'en-proceso'
  | 'sedes-distintas'
  | 'plan-vigente'
  | 'ya-cerrada'
  | 'no-existe'
  | 'demasiados'
  | 'inesperado';

/** Lo que se muestra: sale siempre de la orden, nunca de lo que diga la dirección. */
export type Situacion =
  | 'por-pagar'
  | 'rechazado'
  | 'confirmando'
  | 'activa'
  /** Se pagó, pero no activó nada: fue una prueba o el hotel ya tenía un plan. */
  | 'pagada'
  | 'devuelta';

/** `transaccion`: la que trajo la pasarela al volver. Mientras el servidor no la resuelva, se sigue esperando. */
export function situacionDe(
  { estado, pago, vigencia }: Orden,
  transaccion: string | undefined,
): Situacion {
  if (estado === 'pagada') return vigencia ? 'activa' : 'pagada';
  if (estado === 'anulada') return 'devuelta';
  if (pago?.estado === 'rechazado') return 'rechazado';
  const esperando = pago?.estado === 'pendiente' || (pago !== null && transaccion !== undefined);
  return esperando ? 'confirmando' : 'por-pagar';
}

/** Pasan solos: si ya se veía la orden, se sigue viendo mientras se vuelve a intentar. */
export const esPasajero = (error: ErrorPago): boolean =>
  error === 'sin-conexion' || error === 'demasiados' || error === 'inesperado';

const SEGUNDO = 1_000;
const MINUTO = 60 * SEGUNDO;

/** Cada cuánto volver a preguntar, según lo que se lleva esperando; false: ya no se pregunta solo. */
export function siguienteConsulta(esperaMs: number): number | false {
  if (esperaMs < MINUTO) return 3 * SEGUNDO;
  return esperaMs < 10 * MINUTO ? 10 * SEGUNDO : false;
}
