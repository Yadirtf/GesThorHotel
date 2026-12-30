import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Lo que las reservas necesitan de otros módulos para decir nombres; ellos lo cumplen en la composición. */
export interface NombresDelInventario {
  /** Nombre por id de lo que hay en esas sedes. */
  leer(contexto: ContextoEmpresa, sedes: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

export interface NombresDePlanes {
  /** Por id, también los archivados. El de un convenio suele decir de qué empresa es (#92). */
  leer(
    contexto: ContextoEmpresa,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, { readonly nombre: string; readonly convenio: boolean }>>;
}

export interface NombresDeCompanias {
  /** Razón social por id, también de las archivadas. */
  leer(contexto: ContextoEmpresa, ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

/** null: no es de este hotel. */
export type LeerCompania = (
  contexto: ContextoEmpresa,
  companiaId: string,
) => Promise<{
  readonly archivada: boolean;
  /** null para quien da soporte (ADR-0044). */
  readonly nit: string | null;
  readonly razonSocial: string;
} | null>;

export interface HuespedConocido {
  readonly nombre: string;
  /** false si retiró su autorización: no se le hace una reserva nueva con sus datos (ADR-0015). */
  readonly autoriza: boolean;
  /** Si lo que autorizó incluye guardar por cuál empresa viene (#92). */
  readonly cubreCompania: boolean;
}

export interface NombresDeHuespedes {
  leer(
    contexto: ContextoEmpresa,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, HuespedConocido>>;
}
