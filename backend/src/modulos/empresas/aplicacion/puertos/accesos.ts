import type { SedeAccesible } from '../../../../compartido/dominio/acceso';

/** Quién pide, tal como lo dejó la guarda de autenticación. */
export interface QuienPide {
  readonly cuentaId: string;
  readonly empresaId: string;
}

/** El miembro activo de la empresa y las sedes a las que entra, con su rol en cada una. */
export interface AccesosMiembro {
  readonly miembroId: string;
  readonly esDueno: boolean;
  readonly sedes: readonly SedeAccesible[];
}

/**
 * Lee los accesos de quien pide en cada petición (ADR-0013): quitar un rol vale en la siguiente. null si no
 * es miembro activo de la empresa.
 */
export interface RepositorioAccesos {
  leer(quien: QuienPide): Promise<AccesosMiembro | null>;
}

export const REPOSITORIO_ACCESOS = Symbol('RepositorioAccesos');
