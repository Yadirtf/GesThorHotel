import type { TipoEvento } from './tipos-evento';

/**
 * Hecho del negocio que ya ocurrió. Viaja entre módulos por el outbox transaccional (ADR-0009).
 * La empresa, la sede y el usuario no van aquí: la base los toma del contexto de la transacción.
 * La carga lleva ids, montos (`Dinero` se serializa como texto exacto) y fechas; nunca datos personales.
 */
export interface EventoDominio<TCarga = unknown> {
  /** `<modulo>.<hecho>`, p. ej. `reservas.confirmada`. */
  readonly tipo: TipoEvento;
  /** Versión del esquema de la carga; sube cuando cambia de forma incompatible. Por defecto 1. */
  readonly version?: number;
  readonly ocurridoEn: Date;
  readonly carga: TCarga;
}
