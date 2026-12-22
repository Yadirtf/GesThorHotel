import type { CodigoModulo } from '@gesthor/catalogo';

/** Por qué se otorgó un derecho. Cada origen se cuenta aparte (ADR-0011). */
export type OrigenDerecho = 'suscripcion' | 'prueba' | 'regalo';

/** Un movimiento nuevo de la bitácora de una sede. El actor y la fecha de registro los pone la base. */
export interface MovimientoNuevo {
  readonly modulo: CodigoModulo;
  readonly tipo: 'otorgar' | 'revocar';
  readonly origen: OrigenDerecho;
  /** Desde cuándo vale; en `revocar`, el instante del corte. */
  readonly desde: Date;
  /** null: no vence. Solo al otorgar una suscripción; en `revocar` siempre es null. */
  readonly venceEn: Date | null;
  readonly motivo: string | null;
  readonly pagoRef: string | null;
}

/** Lo que hace falta de la bitácora para calcular el estado, en orden de registro. */
export type Movimiento = Omit<MovimientoNuevo, 'motivo'>;

/** La bitácora de una sede y el instante en que se decide un cambio. */
export interface Situacion {
  readonly movimientos: readonly Movimiento[];
  readonly ahora: Date;
}

export const motivoValido = (motivo: string | null): boolean =>
  motivo !== null && motivo.length >= 1 && motivo.length <= 500;
