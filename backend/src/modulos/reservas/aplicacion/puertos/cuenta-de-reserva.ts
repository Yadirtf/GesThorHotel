import type { Fecha } from '@gesthor/dominio';
import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Cancelacion } from '../../dominio/cancelacion';
import type { Cierre } from '../../dominio/cierre';
import type { NocheVendida } from '../../dominio/reserva';

/** Lo que una reserva le aporta a su cuenta (#86). */
export interface CuentaReservada {
  readonly reservaId: string;
  readonly numero: number;
  readonly entrada: Fecha;
  readonly salida: Fecha;
  readonly huespedId: string | null;
  /** La que se le factura: la suya, o la que responde por su grupo. */
  readonly companiaId: string | null;
  /** El primer día en que lo que debe ya no puede bajar; null: ya llegó o se canceló. Después, irse antes la baja,
   * pero no mientras la deba una empresa (ADR-0036). */
  readonly firmeDesde: Fecha | null;
  /** Las vendidas, en orden, también si se canceló: entonces lo que se cobra es la penalidad. */
  readonly noches: readonly NocheVendida[];
  /** La penalidad nunca pasa del máximo legal sobre lo vendido, aunque se haya anotado más. */
  readonly cancelacion: Cancelacion | null;
  /** La que empezó a usar al llegar; null: no se ha hecho el check-in. */
  readonly primeraNoche: Fecha | null;
  /** La de la estadía: cambia con cada cambio de fechas, habitación o llegada. */
  readonly version: number;
  /** null: no ha hecho el check-out (#102). */
  readonly cierre: Cierre | null;
}

/** Una reserva en pie, con lo que hace falta para saber si tiene garantía (#94). */
export interface ReservaPorLlegar {
  readonly reservaId: string;
  readonly numero: number;
  readonly entrada: Fecha;
  readonly grupoId: string | null;
  /** La suya, o la que responde por su grupo. */
  readonly companiaId: string | null;
  /** Entra hoy o después y no ha llegado. Si no, está porque es del grupo de una que sí: lo que pagó cubre a todas. */
  readonly porLlegar: boolean;
}

/** Lo vendido, leído dentro de la transacción de otro módulo (ADR-0014). */
export interface CuentaDeReserva {
  leer(tx: TransaccionAbierta, reservaId: string): Promise<CuentaReservada | null>;
  /** Las que entran desde `hoy` y siguen en pie, con las demás de sus grupos. */
  porLlegar(tx: TransaccionAbierta, hoy: Fecha): Promise<readonly ReservaPorLlegar[]>;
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
