import { type ErrorDominio, errorDominio } from '@gesthor/dominio';
import type { RolSede } from '../../../compartido/dominio/permisos';

/** Rol de un miembro en una sede. */
export interface AsignacionRol {
  readonly sedeId: string;
  readonly rol: RolSede;
}

export type EstadoMiembro = 'activo' | 'inactivo';

/** Un miembro del equipo tal como lo ve la política: su rol de dueño, su estado y sus roles por sede. */
export interface MiembroEquipo {
  readonly miembroId: string;
  readonly esDueno: boolean;
  readonly estado: EstadoMiembro;
  readonly roles: readonly AsignacionRol[];
}

/** Quién hace el cambio: un dueño (toda la empresa) o un administrador de ciertas sedes. */
export interface ActorEquipo {
  readonly miembroId: string;
  readonly esDueno: boolean;
  /** Sedes donde es administrador. Para el dueño no cuenta: alcanza todas. */
  readonly sedesQueAdministra: readonly string[];
}

/** Tope de asignaciones por petición: más sedes que esto no tiene un hotel de este segmento. */
export const MAXIMO_ROLES = 50;

export type CodigoErrorEquipo =
  | 'equipo.a_si_mismo'
  | 'equipo.fuera_de_alcance'
  | 'equipo.rol_no_permitido'
  | 'equipo.ultimo_dueno'
  | 'equipo.reactivar_solo_dueno'
  | 'equipo.es_dueno'
  | 'equipo.sede_invalida'
  | 'equipo.sedes_repetidas'
  | 'equipo.miembro_inexistente';

export type ErrorEquipo = ErrorDominio<CodigoErrorEquipo>;

const MENSAJES: Readonly<Record<CodigoErrorEquipo, string>> = {
  'equipo.a_si_mismo': 'Tus propios roles y tu acceso los cambia otro dueño',
  'equipo.fuera_de_alcance': 'No puedes cambiar a esta persona: tiene roles que no administras',
  'equipo.rol_no_permitido': 'Ese rol solo lo puede dar el dueño del hotel',
  'equipo.ultimo_dueno': 'Tu hotel necesita al menos un dueño activo',
  'equipo.reactivar_solo_dueno': 'Devolverle el acceso a alguien lo decide un dueño del hotel',
  'equipo.es_dueno':
    'Esta persona es dueña: entra a todas las sedes. Quítale primero el rol de dueño',
  'equipo.sede_invalida': 'Una de las sedes no existe en tu hotel',
  'equipo.sedes_repetidas': 'Cada sede puede tener un solo rol por persona',
  'equipo.miembro_inexistente': 'Esa persona no está en tu equipo',
};

export const errorEquipo = (codigo: CodigoErrorEquipo): ErrorEquipo =>
  errorDominio(codigo, MENSAJES[codigo]);
