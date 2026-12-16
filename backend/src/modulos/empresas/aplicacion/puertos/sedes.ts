import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { MiembroEquipo } from '../../dominio/equipo';
import type { Resultado } from '@gesthor/dominio';
import type { CambiosSede, DatosSede, ErrorSede, EstadoSede, Sede } from '../../dominio/sede';

/**
 * Cambios de las sedes dentro de una transacción con la empresa bloqueada: dos cambios nunca corren a la vez,
 * así el tope, los nombres únicos y «siempre una sede activa» no se rompen con peticiones simultáneas.
 */
export interface CambiosSedes {
  miembro(miembroId: string): Promise<MiembroEquipo | null>;
  /** Todas las sedes del hotel, activas o no (a lo sumo MAXIMO_SEDES). */
  sedes(): Promise<readonly Sede[]>;
  crear(sedeId: string, datos: DatosSede): Promise<void>;
  actualizar(sedeId: string, cambios: CambiosSede): Promise<void>;
  cambiarEstado(sedeId: string, estado: EstadoSede): Promise<void>;
  /** Si alguna invitación pendiente da un rol en esta sede. */
  conInvitacionesPendientes(sedeId: string): Promise<boolean>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioSedes {
  listar(contexto: ContextoEmpresa): Promise<readonly Sede[]>;
  /** Un choque de unicidad en la base (nombre, RNT o id) vuelve como su error de sede, no como excepción. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosSedes) => Promise<Resultado<T, ErrorSede>>,
  ): Promise<Resultado<T, ErrorSede>>;
}

export const REPOSITORIO_SEDES = Symbol('RepositorioSedes');
