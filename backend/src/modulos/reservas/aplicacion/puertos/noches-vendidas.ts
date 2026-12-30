import type { Dinero, Fecha } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

export interface NochesDelDia {
  readonly fecha: Fecha;
  readonly vendidas: number;
  /** De esas, las que no tienen check-in. */
  readonly sinLlegada: number;
  /** Lo que valen, con impuestos y plan. Es lo vendido, no lo cobrado. */
  readonly ingreso: Dinero;
}

export interface NochesVendidas {
  /** Solo los días con alguna. Las canceladas y las que no llegaron no cuentan. */
  readonly dias: readonly NochesDelDia[];
  /** Lo que se cobra por cancelar tarde o no llegar, de las reservas que entraban en esos días. */
  readonly cobrosPorCancelar: Dinero;
  /** La primera noche vendida de la sede; null si nunca ha vendido. */
  readonly primera: Fecha | null;
}

/** Cuántas noches se vendieron por día en la sede activa y cuánto valen, para los informes (#110). Nunca de quién. */
export interface LectorNochesVendidas {
  /** Los dos días incluidos. */
  leer(contexto: ContextoEmpresa, desde: Fecha, hasta: Fecha): Promise<NochesVendidas>;
}

export const NOCHES_VENDIDAS = Symbol('NochesVendidas');
