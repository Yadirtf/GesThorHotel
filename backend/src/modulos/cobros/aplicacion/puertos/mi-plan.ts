import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { ModoPago } from '../../dominio/pago';
import type { Orden } from '../../dominio/orden';

/** Un pago que terminó sin dejar un plan. `sin-usar`: se cobró, pero el hotel ya tenía uno. */
export interface PagoSinPlan {
  readonly ordenId: string;
  readonly resultado: 'rechazado' | 'devuelto' | 'sin-usar';
}

export interface LecturaMiPlan {
  readonly contratada: Orden | null;
  readonly ordenEnProceso: string | null;
  readonly ultimoPago: PagoSinPlan | null;
}

export interface LectorMiPlan {
  /**
   * La última orden que dio un plan y no se devolvió, la que se está pagando con ese modo y el último pago del mes, si
   * no dejó ningún plan.
   */
  leer(contexto: ContextoEmpresa, modo: ModoPago | null, ahora: Date): Promise<LecturaMiPlan>;
}
export const LECTOR_MI_PLAN = Symbol('LectorMiPlan');
