import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { AsignacionRol, EstadoMiembro, MiembroEquipo } from '../../dominio/equipo';

/** Un miembro con lo que se muestra en la lista del equipo. */
export interface FichaMiembro extends MiembroEquipo {
  readonly nombre: string;
  /** Correo o usuario con que entra; null cuando quien mira no debe verlo. */
  readonly correo: string | null;
}

/**
 * Cambios del equipo dentro de una transacción con la empresa bloqueada: dos cambios del mismo equipo nunca
 * corren a la vez, así la regla de «siempre un dueño activo» no se rompe con dos peticiones simultáneas.
 */
export interface CambiosEquipo {
  miembro(miembroId: string): Promise<MiembroEquipo | null>;
  duenosActivos(): Promise<number>;
  sedes(): Promise<readonly string[]>;
  guardarRoles(miembroId: string, roles: readonly AsignacionRol[]): Promise<void>;
  cambiarEstado(miembroId: string, estado: EstadoMiembro): Promise<void>;
  cambiarDueno(miembroId: string, esDueno: boolean): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

/** Un miembro con la cuenta a la que pertenece. */
export interface MiembroDeEmpresa extends MiembroEquipo {
  readonly cuentaId: string;
}

/**
 * Nombre y correo de las cuentas del equipo. Los da identidad (su DirectorioCuentas): empresas no lee las
 * tablas de cuentas.
 */
export interface DirectorioDelEquipo {
  delEquipo(
    contexto: ContextoEmpresa,
  ): Promise<ReadonlyMap<string, { readonly nombre: string; readonly correo: string }>>;
}

export interface RepositorioEquipo {
  listar(contexto: ContextoEmpresa): Promise<readonly MiembroDeEmpresa[]>;
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosEquipo) => Promise<T>,
  ): Promise<T>;
}

export const REPOSITORIO_EQUIPO = Symbol('RepositorioEquipo');
