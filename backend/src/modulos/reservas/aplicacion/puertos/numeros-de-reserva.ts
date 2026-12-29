import type { Fecha } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Lo que identifica una reserva ante quien la paga, sin decir quién se alojó (#101). */
export interface NumeroDeReserva {
  readonly numero: number;
  readonly entrada: Fecha;
  readonly salida: Fecha;
}

export interface NumerosDeReserva {
  /** De todas las sedes del contexto, no solo de la activa. */
  leer(
    contexto: ContextoEmpresa,
    reservaIds: readonly string[],
  ): Promise<ReadonlyMap<string, NumeroDeReserva>>;
}

export const NUMEROS_DE_RESERVA = Symbol('NumerosDeReserva');
