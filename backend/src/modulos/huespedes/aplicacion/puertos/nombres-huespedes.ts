import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

export interface NombreHuesped {
  /** Nombres y apellidos. */
  readonly nombre: string;
  /** false si retiró su autorización: sus datos no se usan en nada nuevo (ADR-0015). */
  readonly autoriza: boolean;
  /** Si el texto que aceptó incluye guardar por cuál empresa viene (#92). */
  readonly cubreCompania: boolean;
}

/** Cómo se llaman esos huéspedes de la empresa, para otros módulos (#80). Sin celular ni documento. */
export interface NombresHuespedes {
  leer(
    contexto: ContextoEmpresa,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, NombreHuesped>>;
}

export const NOMBRES_HUESPEDES = Symbol('NombresHuespedes');
