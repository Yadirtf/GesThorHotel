import type { Fecha } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Una reserva como la dice el resto del hotel, con las mismas reglas para nombrar a quien se hospeda. */
export interface ReservaNombrada {
  readonly reservaId: string;
  readonly numero: number;
  readonly huesped: string | null;
  readonly entrada: Fecha;
  readonly salida: Fecha;
}

export interface NombresDelCierre {
  reservas(
    contexto: ContextoEmpresa,
    reservaIds: readonly string[],
  ): Promise<readonly ReservaNombrada[]>;
  /** Por cuenta. Quien ya no está en el equipo no viene. */
  personas(contexto: ContextoEmpresa): Promise<ReadonlyMap<string, string>>;
}

export const NOMBRES_DEL_CIERRE = Symbol('NombresDelCierre');
