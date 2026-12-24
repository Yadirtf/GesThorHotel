import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** La razón social de esas compañías, por id. También las archivadas: su historial las nombra. */
export interface NombresCompanias {
  leer(
    contexto: ContextoEmpresa,
    companiaIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>>;
}

export const NOMBRES_COMPANIAS = Symbol('NombresCompanias');
