import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Cómo se llaman esos planes de la sede activa, por id (#79). También los archivados: lo ya vendido los nombra. */
export interface NombresPlanes {
  leer(
    contexto: ContextoEmpresa,
    planIds: readonly string[],
  ): Promise<ReadonlyMap<string, NombreDePlan>>;
}

export interface NombreDePlan {
  readonly nombre: string;
  /** Su nombre suele decir de qué empresa es (#92). */
  readonly convenio: boolean;
}

export const NOMBRES_PLANES = Symbol('NombresPlanes');
