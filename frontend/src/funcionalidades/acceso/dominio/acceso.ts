import type { Permiso, RolEfectivo } from '@/compartido/dominio/roles';

/** Una sede a la que entra quien tiene la sesión, con su rol y lo que puede hacer en ella. */
export interface SedeAcceso {
  readonly sedeId: string;
  readonly nombre: string;
  readonly rol: RolEfectivo;
  readonly permisos: readonly Permiso[];
}

/** Lo que la API dice de quien tiene la sesión (GET /mi-acceso). */
export interface MiAcceso {
  /** Su ficha en el equipo: la app lo marca con «Tú» y no le ofrece cambiarse a sí mismo. */
  readonly miembroId: string | null;
  readonly esDueno: boolean;
  readonly sedes: readonly SedeAcceso[];
}

export type ErrorAcceso = { readonly tipo: 'sin-conexion' } | { readonly tipo: 'inesperado' };

/**
 * La sede en la que trabaja al abrir la app: si solo entra a una, esa; si la que eligió la última vez sigue
 * en su lista, esa; si no, ninguna y la app le pregunta. Nunca adivina entre varias: anotar un cobro en la
 * sede equivocada es peor que tocar un botón más.
 */
export function sedeInicial(sedes: readonly SedeAcceso[], guardada: string | null): string | null {
  const [unica, ...resto] = sedes;
  if (unica && resto.length === 0) return unica.sedeId;
  return sedes.some((s) => s.sedeId === guardada) ? guardada : null;
}

export function puedeEn(sede: SedeAcceso | null, permiso: Permiso): boolean {
  return sede?.permisos.includes(permiso) ?? false;
}
