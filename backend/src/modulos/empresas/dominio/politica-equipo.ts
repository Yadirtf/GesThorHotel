import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { ROLES_QUE_ASIGNA_ADMINISTRADOR, type RolSede } from '../../../compartido/dominio/permisos';
import {
  type ActorEquipo,
  type AsignacionRol,
  type ErrorEquipo,
  errorEquipo,
  type EstadoMiembro,
  MAXIMO_ROLES,
  type MiembroEquipo,
} from './equipo';

const operativo = (rol: RolSede): boolean => ROLES_QUE_ASIGNA_ADMINISTRADOR.includes(rol);

/**
 * Un administrador solo toca a quien está por completo dentro de su alcance: no dueños, y con roles
 * operativos únicamente en sedes que él administra. Así no puede quitar ni cambiar lo que dio un dueño.
 */
function alcanzaA(actor: ActorEquipo, objetivo: MiembroEquipo): boolean {
  if (actor.esDueno) return true;
  return (
    !objetivo.esDueno &&
    objetivo.roles.every((r) => operativo(r.rol) && actor.sedesQueAdministra.includes(r.sedeId))
  );
}

/**
 * Los roles que quedarán tras el cambio (ADR-0013). El dueño reemplaza el conjunto entero; un administrador
 * solo las filas de sus sedes, con roles operativos, y lo de las demás sedes se conserva.
 */
export function rolesTrasCambio(
  actor: ActorEquipo,
  objetivo: MiembroEquipo,
  nuevos: readonly AsignacionRol[],
  sedesDeLaEmpresa: readonly string[],
): Resultado<readonly AsignacionRol[], ErrorEquipo> {
  if (actor.miembroId === objetivo.miembroId) return fallo(errorEquipo('equipo.a_si_mismo'));
  if (objetivo.esDueno) return fallo(errorEquipo('equipo.es_dueno'));
  const sedes = nuevos.map((n) => n.sedeId);
  if (nuevos.length > MAXIMO_ROLES || new Set(sedes).size !== sedes.length) {
    return fallo(errorEquipo('equipo.sedes_repetidas'));
  }
  if (!sedes.every((s) => sedesDeLaEmpresa.includes(s))) {
    return fallo(errorEquipo('equipo.sede_invalida'));
  }
  if (actor.esDueno) return exito(nuevos);
  const propias = (sedeId: string) => actor.sedesQueAdministra.includes(sedeId);
  const tocadas = objetivo.roles.filter((r) => propias(r.sedeId));
  if (
    tocadas.some((r) => !operativo(r.rol)) ||
    objetivo.roles.some((r) => r.rol === 'administrador')
  ) {
    return fallo(errorEquipo('equipo.fuera_de_alcance'));
  }
  if (!nuevos.every((n) => propias(n.sedeId))) return fallo(errorEquipo('equipo.fuera_de_alcance'));
  if (!nuevos.every((n) => operativo(n.rol))) return fallo(errorEquipo('equipo.rol_no_permitido'));
  return exito([...objetivo.roles.filter((r) => !propias(r.sedeId)), ...nuevos]);
}

/** Dar de baja o reactivar. Nunca a sí mismo; nunca dejar la empresa sin un dueño activo. */
export function validarCambioEstado(
  actor: ActorEquipo,
  objetivo: MiembroEquipo,
  estado: EstadoMiembro,
  duenosActivos: number,
): Resultado<EstadoMiembro, ErrorEquipo> {
  if (actor.miembroId === objetivo.miembroId) return fallo(errorEquipo('equipo.a_si_mismo'));
  if (!alcanzaA(actor, objetivo)) return fallo(errorEquipo('equipo.fuera_de_alcance'));
  const quitaUnDueno = objetivo.esDueno && objetivo.estado === 'activo' && estado === 'inactivo';
  if (quitaUnDueno && duenosActivos <= 1) return fallo(errorEquipo('equipo.ultimo_dueno'));
  return exito(estado);
}

/** Nombrar o quitar dueños: solo un dueño, nunca a sí mismo, y siempre queda uno activo. */
export function validarCambioDueno(
  actor: ActorEquipo,
  objetivo: MiembroEquipo,
  esDueno: boolean,
  duenosActivos: number,
): Resultado<boolean, ErrorEquipo> {
  if (!actor.esDueno) return fallo(errorEquipo('equipo.rol_no_permitido'));
  if (actor.miembroId === objetivo.miembroId) return fallo(errorEquipo('equipo.a_si_mismo'));
  const quitaUnDueno = objetivo.esDueno && objetivo.estado === 'activo' && !esDueno;
  if (quitaUnDueno && duenosActivos <= 1) return fallo(errorEquipo('equipo.ultimo_dueno'));
  return exito(esDueno);
}
