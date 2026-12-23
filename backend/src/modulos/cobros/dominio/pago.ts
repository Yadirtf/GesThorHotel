import type { Dinero } from '@gesthor/dominio';

/** En orden: un pago solo avanza. De rechazado a aprobado sí: si la pasarela dice que cobró, cobró. */
const RANGO = ['creado', 'pendiente', 'rechazado', 'aprobado', 'anulado'] as const;
/** Con el que empiezan las referencias que nacen aquí. */
export const PREFIJO_REFERENCIA = 'gta-';
export type EstadoPago = (typeof RANGO)[number];
export type ModoPago = 'prueba' | 'real';
export type EstadoOrden = 'pendiente' | 'pagada' | 'anulada';

/** Lo que la pasarela responde al preguntarle por una transacción. */
export interface Transaccion {
  readonly id: string;
  readonly referencia: string;
  readonly estado: Exclude<EstadoPago, 'creado'>;
  /** null: en una moneda que no se cobra. */
  readonly monto: Dinero | null;
  /** Por qué se rechazó, con las palabras de la pasarela. Se muestra y no se guarda. */
  readonly motivoRechazo: string | null;
}

/** El pago y su orden, leídos con la orden bloqueada. */
export interface PagoEnCurso {
  readonly estado: EstadoPago;
  readonly transaccionId: string | null;
  readonly orden: { readonly estado: EstadoOrden; readonly total: Dinero };
  /** Otro pago de la misma orden ya quedó aprobado. */
  readonly otroAprobado: boolean;
}

export type Resolucion =
  | {
      readonly tipo: 'aplicar';
      readonly pago: Transaccion['estado'];
      readonly orden: EstadoOrden;
      /** Se cobró por una orden que ya estaba pagada o anulada: alguien debe devolver este dinero. */
      readonly porDevolver: boolean;
    }
  | { readonly tipo: 'sin-cambio' }
  | { readonly tipo: 'alerta'; readonly motivo: 'monto-distinto' | 'transaccion-distinta' };

/**
 * Qué cambia en el pago con lo que dijo la pasarela (#75, #76). Repetirlo, o que llegue en desorden, da el mismo
 * resultado.
 */
export function resolverPago(pago: PagoEnCurso, transaccion: Transaccion): Resolucion {
  const { orden } = pago;
  const aprobado = transaccion.estado === 'aprobado';
  if (!transaccion.monto?.esIgualA(orden.total)) {
    return { tipo: 'alerta', motivo: 'monto-distinto' };
  }
  const cerrado = pago.estado === 'aprobado' || pago.estado === 'anulado';
  if (cerrado && pago.transaccionId !== transaccion.id) {
    return aprobado ? { tipo: 'alerta', motivo: 'transaccion-distinta' } : { tipo: 'sin-cambio' };
  }
  if (RANGO.indexOf(transaccion.estado) <= RANGO.indexOf(pago.estado)) {
    return { tipo: 'sin-cambio' };
  }
  return {
    tipo: 'aplicar',
    pago: transaccion.estado,
    orden: ordenTras(transaccion.estado, pago),
    porDevolver: aprobado && orden.estado !== 'pendiente',
  };
}

function ordenTras(
  estado: Transaccion['estado'],
  { orden, otroAprobado }: PagoEnCurso,
): EstadoOrden {
  if (estado === 'aprobado' && orden.estado === 'pendiente') return 'pagada';
  // Se devolvió el dinero: la orden solo sigue pagada si otro pago la cubre.
  if (estado === 'anulado' && orden.estado === 'pagada' && !otroAprobado) return 'anulada';
  return orden.estado;
}
