import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { TipoEvento } from '../../../../compartido/dominio/tipos-evento';
import type { Hecho } from '../../dominio/movimiento';
import type { Periodo } from '../../dominio/periodo';

/** El último hecho que ya se vio: la página siguiente empieza justo después. */
export interface Posicion {
  readonly ocurridoEn: Date;
  readonly id: string;
}

export interface ConsultaHechos {
  readonly periodo: Periodo;
  readonly usuarioId: string | null;
  readonly tipos: readonly TipoEvento[] | null;
  readonly despuesDe: Posicion | null;
  readonly cuantos: number;
}

/** Solo se lee: las filas las escribe la base al registrarse cada evento (ADR-0016). */
export interface RegistroActividad {
  /** Del más reciente al más antiguo, de toda la empresa. */
  leer(contexto: ContextoEmpresa, consulta: ConsultaHechos): Promise<readonly Hecho[]>;
}

export const REGISTRO_ACTIVIDAD = Symbol('RegistroActividad');
