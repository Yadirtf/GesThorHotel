import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { AsignacionRol, MiembroEquipo } from '../../dominio/equipo';
import type { Invitacion } from '../../dominio/invitacion';

/** Datos de una invitación nueva, ya validados; el usuario lo reserva la base. */
export interface InvitacionNueva {
  readonly id: string;
  readonly nombre: string;
  readonly usuario: string;
  readonly roles: readonly AsignacionRol[];
  readonly creadaPor: string;
  readonly venceEn: Date;
}

/** Cambios de invitaciones dentro de una transacción con la empresa bloqueada (tope y actor consistentes). */
export interface CambiosInvitaciones {
  miembro(miembroId: string): Promise<MiembroEquipo | null>;
  /** Sedes de la empresa con su nombre (el nombre arma el usuario: ana.brisas). */
  sedes(): Promise<ReadonlyMap<string, string>>;
  /** Pendientes, vencidas o no: cada una guarda un usuario reservado hasta que se anula (cuenta en el tope). */
  sinAceptar(): Promise<number>;
  invitacion(id: string): Promise<Invitacion | null>;
  reservarUsuario(base: string, invitacionId: string): Promise<string>;
  crear(invitacion: InvitacionNueva): Promise<void>;
  renovar(id: string, venceEn: Date): Promise<void>;
  anular(id: string): Promise<void>;
  /** Guarda el hash del token (el token mismo nunca se guarda); reemplaza el anterior. */
  emitirToken(id: string, hash: Uint8Array, venceEn: Date): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioInvitaciones {
  /** Pendientes de la empresa, las más nuevas primero, como mucho el tope. */
  pendientes(contexto: ContextoEmpresa): Promise<readonly Invitacion[]>;
  gestionar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosInvitaciones) => Promise<T>,
  ): Promise<T>;
}

/** Token de un enlace: 256 bits al azar para la persona, y su SHA-256 para la base. */
export interface GeneradorTokens {
  nuevo(): { readonly token: string; readonly hash: Uint8Array };
}

/** Ids nuevos de invitación. */
export type GeneradorIds = () => string;

export const REPOSITORIO_INVITACIONES = Symbol('RepositorioInvitaciones');
export const GENERADOR_TOKENS = Symbol('GeneradorTokens');
