import { type Dinero, fechaEn } from '@gesthor/dominio';

import type { SedeContratada } from './orden';

/** El día de hoy en Colombia: así cuenta el servidor la vigencia. */
export const hoyEnColombia = (): string => fechaEn(new Date(), 'America/Bogota');

/** Lo que el hotel tiene o tuvo contratado. */
export interface PlanContratado {
  readonly nombre: string;
  readonly estado: 'vigente' | 'vencido';
  readonly desde: string;
  readonly ultimoDia: string;
  readonly total: Dinero;
  /** Con todos sus módulos: los del plan y los que se sumaron. */
  readonly sedes: readonly SedeContratada[];
}

export interface PagoSinPlan {
  readonly ordenId: string;
  /** `sin-usar`: se cobró, pero el hotel ya tenía un plan. */
  readonly resultado: 'rechazado' | 'devuelto' | 'sin-usar';
}

export interface MiPlan {
  readonly plan: PlanContratado | null;
  readonly ordenEnProceso: { readonly ordenId: string } | null;
  /** El último pago del mes, si no dejó ningún plan. */
  readonly ultimoPago: PagoSinPlan | null;
}
