import type { Fecha } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

export interface DiasCerrados {
  /** Cuántas habitaciones activas había al cerrar cada uno. */
  readonly habitaciones: ReadonlyMap<Fecha, number>;
  /** El primero que cerró la sede; null si nunca ha cerrado. */
  readonly primero: Fecha | null;
}

/** Qué días cerró la sede activa, para los informes (#110). Los dos días incluidos. */
export interface LectorDiasCerrados {
  leer(contexto: ContextoEmpresa, desde: Fecha, hasta: Fecha): Promise<DiasCerrados>;
}

export const DIAS_CERRADOS = Symbol('DiasCerrados');
