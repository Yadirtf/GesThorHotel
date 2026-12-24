import type { Fecha } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { PorLlegar } from '../../dominio/garantia';

/** Lo que otros módulos dicen de una reserva, para mostrarla. */
export interface ReservaNombrada {
  readonly reservaId: string;
}

export interface ReservasNombradas<R extends ReservaNombrada> {
  /** En el orden de los ids. */
  leer(contexto: ContextoEmpresa, reservaIds: readonly string[]): Promise<readonly R[]>;
}

export interface CompaniasConCredito {
  leer(contexto: ContextoEmpresa, companiaIds: readonly string[]): Promise<ReadonlySet<string>>;
}

export interface LectorDeGarantias {
  /** Las que siguen en pie y cuáles de ellas tienen dinero recibido, leídas a la vez. */
  leer(
    contexto: ContextoEmpresa,
    hoy: Fecha,
  ): Promise<{ readonly reservas: readonly PorLlegar[]; readonly conPago: ReadonlySet<string> }>;
}

export const LECTOR_GARANTIAS = Symbol('LectorDeGarantias');
