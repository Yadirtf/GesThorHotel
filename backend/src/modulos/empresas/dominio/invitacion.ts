import { type ErrorDominio, errorDominio } from '@gesthor/dominio';
import type { AsignacionRol } from './equipo';

/** Cuánto vale un enlace de invitación (ADR-0013): 72 horas, de un solo uso. */
export const VIGENCIA_INVITACION_MS = 72 * 60 * 60 * 1000;
/**
 * Invitaciones sin aceptar a la vez por empresa, vencidas incluidas (cada una reserva un usuario único en todo el
 * sistema hasta que se anula): frena el abuso sin estorbar a un hotel real.
 */
export const MAXIMO_PENDIENTES = 50;
/**
 * Cuánto se guarda una invitación vencida sin aceptar (#170): durante ese tiempo se ve como «Venció» y se puede
 * generar un enlace nuevo; después se retira sola, deja de contar en el tope y su usuario queda libre.
 */
export const RETENCION_VENCIDA_MS = 30 * 24 * 60 * 60 * 1000;
/** Veces que se puede generar un enlace nuevo para la misma invitación. */
export const MAXIMO_REENVIOS = 10;

export type EstadoInvitacion = 'pendiente' | 'aceptada' | 'anulada';

/** Una invitación al equipo: a quién, con qué usuario y qué roles tendrá al aceptar. Sin correo. */
export interface Invitacion {
  readonly id: string;
  readonly nombre: string;
  readonly usuario: string;
  readonly roles: readonly AsignacionRol[];
  readonly estado: EstadoInvitacion;
  readonly venceEn: Date;
  readonly reenvios: number;
}

export const estaVigente = (invitacion: Invitacion, ahora: Date): boolean =>
  invitacion.estado === 'pendiente' && invitacion.venceEn.getTime() > ahora.getTime();

export const venceDesde = (ahora: Date): Date => new Date(ahora.getTime() + VIGENCIA_INVITACION_MS);

export type CodigoErrorInvitacion =
  | 'invitaciones.tope'
  | 'invitaciones.reenvios'
  | 'invitaciones.sin_roles'
  | 'invitaciones.no_pendiente'
  | 'invitaciones.inexistente';

export type ErrorInvitacion = ErrorDominio<CodigoErrorInvitacion>;

const MENSAJES: Readonly<Record<CodigoErrorInvitacion, string>> = {
  'invitaciones.tope': `Tienes ${MAXIMO_PENDIENTES} invitaciones sin aceptar. Anula las que ya no sirvan`,
  'invitaciones.reenvios': 'Ya generaste muchos enlaces para esta invitación. Anúlala y crea otra',
  'invitaciones.sin_roles': 'Elige al menos una sede y el rol que tendrá en ella',
  'invitaciones.no_pendiente': 'Esta invitación ya se aceptó o se anuló',
  'invitaciones.inexistente': 'Esa invitación no existe',
};

export const errorInvitacion = (codigo: CodigoErrorInvitacion): ErrorInvitacion =>
  errorDominio(codigo, MENSAJES[codigo]);

/** Cuándo se retira sola una invitación que vence en `venceEn` si nadie genera un enlace nuevo. */
export const retiraEn = (venceEn: Date): Date => new Date(venceEn.getTime() + RETENCION_VENCIDA_MS);

/** Las invitaciones vencidas antes de esta fecha ya se pueden retirar. */
export const retirablesAntesDe = (ahora: Date): Date =>
  new Date(ahora.getTime() - RETENCION_VENCIDA_MS);
