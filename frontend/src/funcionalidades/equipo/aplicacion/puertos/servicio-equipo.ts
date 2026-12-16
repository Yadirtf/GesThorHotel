import type { Resultado } from '@gesthor/dominio';

import type {
  AsignacionRol,
  EnlaceInvitacion,
  ErrorEquipo,
  InvitacionPendiente,
  Miembro,
  NuevaInvitacion,
} from '../../dominio/equipo';

type R<T> = Promise<Resultado<T, ErrorEquipo>>;

/** El equipo de la empresa en la API (ADR-0013). Cada llamada viaja con la sede activa. */
export interface ServicioMiembros {
  readonly listar: () => R<readonly Miembro[]>;
  readonly cambiarRoles: (
    miembroId: string,
    roles: readonly AsignacionRol[],
  ) => R<readonly AsignacionRol[]>;
  readonly cambiarDueno: (miembroId: string, esDueno: boolean) => R<void>;
  readonly cambiarEstado: (miembroId: string, estado: 'activo' | 'inactivo') => R<void>;
}

export interface ServicioInvitaciones {
  readonly pendientes: () => R<readonly InvitacionPendiente[]>;
  readonly invitar: (invitacion: NuevaInvitacion) => R<EnlaceInvitacion>;
  readonly reenviar: (invitacionId: string) => R<EnlaceInvitacion>;
  readonly anular: (invitacionId: string) => R<void>;
}

export type ServicioEquipo = ServicioMiembros & ServicioInvitaciones;
