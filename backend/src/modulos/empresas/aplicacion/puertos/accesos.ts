import type { SedeAccesible } from '../../../../compartido/dominio/acceso';

/** Quién pide, tal como lo dejó la guarda de autenticación. */
export interface QuienPide {
  readonly cuentaId: string;
  readonly empresaId: string;
}

/** Además, cómo entró: con PIN solo vale la sede del dispositivo compartido (#66). */
export interface SesionQuePide extends QuienPide {
  readonly metodo: 'pwd' | 'otp' | 'pin';
  readonly sedeDispositivo: string | null;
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

/** Con PIN, solo la sede del dispositivo; si no se sabe cuál es, ninguna. */
export function accesosDeSesion(
  { metodo, sedeDispositivo }: SesionQuePide,
  miembro: AccesosMiembro | null,
): AccesosMiembro | null {
  if (miembro === null || metodo !== 'pin') return miembro;
  return { ...miembro, sedes: miembro.sedes.filter((s) => s.sedeId === sedeDispositivo) };
}

export const REPOSITORIO_ACCESOS = Symbol('RepositorioAccesos');
