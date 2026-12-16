import type { RolSede } from '@/compartido/dominio/roles';

export interface AsignacionRol {
  readonly sedeId: string;
  readonly rol: RolSede;
}

/** Una persona del equipo tal como la ve quien pide (un administrador no ve el correo de los dueños). */
export interface Miembro {
  readonly miembroId: string;
  readonly nombre: string;
  /** Correo, o usuario corto si entra sin correo; null si quien mira no debe verlo. */
  readonly correo: string | null;
  readonly esDueno: boolean;
  readonly estado: 'activo' | 'inactivo';
  readonly roles: readonly AsignacionRol[];
}

export interface InvitacionPendiente {
  readonly invitacionId: string;
  readonly nombre: string;
  readonly usuario: string;
  readonly roles: readonly AsignacionRol[];
  readonly venceEn: Date;
  readonly vencida: boolean;
  /** Si nadie genera un enlace nuevo, ese día se retira sola y su usuario queda libre. */
  readonly retiraEn: Date;
}

/** Enlace recién creado: el token solo existe aquí, nunca se vuelve a mostrar. */
export interface EnlaceInvitacion {
  readonly invitacionId: string;
  readonly usuario: string;
  readonly token: string;
  readonly venceEn: Date;
}

export interface NuevaInvitacion {
  readonly nombre: string;
  readonly roles: readonly AsignacionRol[];
}

/**
 * - sin-permiso: la sede activa no le deja ver o gestionar el equipo.
 * - elegir-sede: entra a varias sedes y la API no sabe en cuál trabaja.
 * - rechazado: una regla del equipo (último dueño, tope de invitaciones…): trae el mensaje de la API.
 * - datos: la API señaló campos del formulario.
 */
export type ErrorEquipo =
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'elegir-sede' }
  | { readonly tipo: 'no-encontrado' }
  | { readonly tipo: 'rechazado'; readonly mensaje: string }
  | { readonly tipo: 'datos'; readonly campos: Readonly<Record<string, string>> }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };
