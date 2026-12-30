import type { Fecha } from '@gesthor/dominio';
import type { TransaccionAbierta } from '../../../../compartido/aplicacion/puertos/transaccion-abierta';

export interface CajaSinCerrar {
  /** La cuenta de quien la abrió. */
  readonly abiertaPor: string;
  readonly abiertaEn: Date;
}

/** Lo que las cuentas y las cajas dicen al cerrar el día (#109). Corre en la transacción de quien llama (ADR-0042). */
export interface CuentasParaElCierre {
  /**
   * Las que hacen pensar que sí llegó aunque no se anotó: tienen un consumo, o un pago recibido desde el día de su
   * entrada. Lo anulado y lo devuelto no cuenta.
   */
  conSenales(
    tx: TransaccionAbierta,
    reservas: readonly { readonly reservaId: string; readonly entrada: Fecha }[],
  ): Promise<ReadonlySet<string>>;
  /** Las que ya estaban abiertas cuando terminó esa noche, de la más antigua a la más reciente. Sin decir cuánto tienen. */
  cajasSinCerrar(
    tx: TransaccionAbierta,
    noche: Fecha,
    maximo: number,
  ): Promise<{ readonly primeras: readonly CajaSinCerrar[]; readonly cuantas: number }>;
}

export const CUENTAS_PARA_EL_CIERRE = Symbol('CuentasParaElCierre');
