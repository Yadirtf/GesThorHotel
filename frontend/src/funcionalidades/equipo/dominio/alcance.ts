import { rolesAsignables, type RolSede } from '@/compartido/dominio/roles';

import type { AsignacionRol, Miembro } from './equipo';

/** Quien gestiona: su ficha, si es dueño y las sedes que administra. */
export interface Gestor {
  readonly miembroId: string | null;
  readonly esDueno: boolean;
  readonly sedesQueAdministra: readonly string[];
}

/**
 * Espejo de la regla de la API (politica-equipo.ts) para ofrecer solo lo que se puede hacer: nadie se cambia
 * a sí mismo; un administrador solo toca a quien está por completo en sus sedes con roles operativos. La API
 * decide de todos modos.
 */
export function puedeGestionarA(gestor: Gestor, miembro: Miembro): boolean {
  if (gestor.miembroId === miembro.miembroId) return false;
  if (gestor.esDueno) return true;
  const operativos = rolesAsignables(false);
  return (
    !miembro.esDueno &&
    miembro.roles.length > 0 &&
    miembro.roles.every(
      (r) => operativos.includes(r.rol) && gestor.sedesQueAdministra.includes(r.sedeId),
    )
  );
}

/** Rol elegido en cada sede del editor; '' es «Sin acceso». */
export type RolesPorSede = Readonly<Record<string, RolSede | ''>>;

export function rolesPorSede(
  sedes: readonly string[],
  roles: readonly AsignacionRol[],
): RolesPorSede {
  return Object.fromEntries(
    sedes.map((sedeId) => [sedeId, roles.find((r) => r.sedeId === sedeId)?.rol ?? '']),
  );
}

export function asignacionesDe(valores: RolesPorSede): readonly AsignacionRol[] {
  return Object.entries(valores).flatMap(([sedeId, rol]) => (rol === '' ? [] : [{ sedeId, rol }]));
}

export function mismosRoles(a: readonly AsignacionRol[], b: readonly AsignacionRol[]): boolean {
  const clave = (roles: readonly AsignacionRol[]) =>
    roles
      .map((r) => `${r.sedeId}:${r.rol}`)
      .sort()
      .join('|');
  return clave(a) === clave(b);
}
