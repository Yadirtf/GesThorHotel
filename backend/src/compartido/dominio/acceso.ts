import type { Permiso, RolEfectivo } from './permisos';

/** Una sede a la que la persona tiene acceso, con su rol en ella. */
export interface SedeAccesible {
  readonly sedeId: string;
  readonly nombre: string;
  readonly rol: RolEfectivo;
}

/**
 * Lo que puede hacer quien pide, resuelto por la guarda de autorización en cada petición (ADR-0013): los roles
 * se leen de la base cada vez, así quitar un rol vale en la siguiente petición.
 */
export interface AccesoDePeticion {
  readonly miembroId: string;
  readonly esDueno: boolean;
  readonly sedeActivaId: string;
  readonly rol: RolEfectivo;
  readonly permisos: readonly Permiso[];
  readonly sedes: readonly SedeAccesible[];
  /** El módulo de la ruta está apagado en la sede activa: la transacción se abre en solo lectura (ADR-0011). */
  readonly soloLectura: boolean;
}

export const idsDeSedes = (acceso: AccesoDePeticion): readonly string[] =>
  acceso.sedes.map((sede) => sede.sedeId);
