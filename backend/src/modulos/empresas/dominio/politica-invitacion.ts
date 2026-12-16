import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { ActorEquipo, AsignacionRol, ErrorEquipo } from './equipo';
import {
  type ErrorInvitacion,
  errorInvitacion,
  type Invitacion,
  MAXIMO_PENDIENTES,
  MAXIMO_REENVIOS,
} from './invitacion';
import { alcanzaA, rolesTrasCambio } from './politica-equipo';

/** Alguien que aún no está en el equipo: sin roles, para medir lo que se le puede dar. */
const NADIE = { miembroId: '', esDueno: false, estado: 'activo', roles: [] } as const;

/**
 * Los roles de una invitación siguen las reglas de dar roles (ADR-0013): el dueño da cualquiera; un administrador,
 * solo roles operativos en las sedes que administra. Al menos una sede.
 */
export function validarNuevaInvitacion(
  actor: ActorEquipo,
  roles: readonly AsignacionRol[],
  sedesDeLaEmpresa: readonly string[],
  pendientes: number,
): Resultado<readonly AsignacionRol[], ErrorEquipo | ErrorInvitacion> {
  if (roles.length === 0) return fallo(errorInvitacion('invitaciones.sin_roles'));
  if (pendientes >= MAXIMO_PENDIENTES) return fallo(errorInvitacion('invitaciones.tope'));
  return rolesTrasCambio(actor, NADIE, roles, sedesDeLaEmpresa);
}

/** Ver, reenviar o anular: el dueño todas; un administrador, las que dan solo roles de su alcance. */
export const puedeGestionar = (actor: ActorEquipo, invitacion: Invitacion): boolean =>
  alcanzaA(actor, { ...NADIE, roles: invitacion.roles });

export function validarReenvio(
  actor: ActorEquipo,
  invitacion: Invitacion,
): Resultado<Invitacion, ErrorInvitacion> {
  if (!puedeGestionar(actor, invitacion)) return fallo(errorInvitacion('invitaciones.inexistente'));
  if (invitacion.estado !== 'pendiente') return fallo(errorInvitacion('invitaciones.no_pendiente'));
  if (invitacion.reenvios >= MAXIMO_REENVIOS)
    return fallo(errorInvitacion('invitaciones.reenvios'));
  return exito(invitacion);
}

export function validarAnulacion(
  actor: ActorEquipo,
  invitacion: Invitacion,
): Resultado<Invitacion, ErrorInvitacion> {
  if (!puedeGestionar(actor, invitacion)) return fallo(errorInvitacion('invitaciones.inexistente'));
  if (invitacion.estado !== 'pendiente') return fallo(errorInvitacion('invitaciones.no_pendiente'));
  return exito(invitacion);
}
