import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Permiso, RolSede } from '../../../../compartido/dominio/permisos';

export interface PersonaDeSede {
  readonly miembroId: string;
  readonly nombre: string;
  readonly rol: RolSede;
}

/** Quiénes trabajan hoy en la sede activa y pueden hacer algo, para asignarles trabajo (#89). */
export interface PersonalDeSede {
  /** Activas, con un rol en la sede que da ese permiso, por nombre. Los dueños no: no tienen rol de sede. */
  conPermiso(contexto: ContextoEmpresa, permiso: Permiso): Promise<readonly PersonaDeSede[]>;
}

export const PERSONAL_DE_SEDE = Symbol('PersonalDeSede');
