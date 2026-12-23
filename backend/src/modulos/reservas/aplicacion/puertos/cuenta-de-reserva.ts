import type { Fecha } from '@gesthor/dominio';
import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Cancelacion } from '../../dominio/cancelacion';
import type { NocheVendida } from '../../dominio/reserva';

/** Lo que una reserva le aporta a su cuenta (#86). */
export interface CuentaReservada {
  readonly reservaId: string;
  readonly numero: number;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  readonly huespedId: string | null;
  /** Las vendidas, en orden, también si se canceló: entonces lo que se cobra es la penalidad. */
  readonly noches: readonly NocheVendida[];
  /** La penalidad nunca pasa del máximo legal sobre lo vendido, aunque se haya anotado más. */
  readonly cancelacion: Cancelacion | null;
}

/** Lo vendido, leído dentro de la transacción de otro módulo (ADR-0014). */
export interface CuentaDeReserva {
  leer(tx: TransaccionAbierta, reservaId: string): Promise<CuentaReservada | null>;
  /**
   * Toma el turno de las ventas de la sede y lee: hasta terminar, nadie mueve ni cancela esa reserva. Quien ya tenga
   * otro turno lo toma siempre antes que este.
   */
  retener(
    tx: TransaccionAbierta,
    contexto: ContextoEmpresa,
    reservaId: string,
  ): Promise<CuentaReservada | null>;
}

export const CUENTA_DE_RESERVA = Symbol('CuentaDeReserva');
