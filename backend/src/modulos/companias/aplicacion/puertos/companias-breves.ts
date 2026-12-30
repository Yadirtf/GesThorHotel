import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Busqueda } from '../../dominio/busqueda';

/** Lo que basta para reconocerla: ni su contacto ni su crédito. */
export interface CompaniaBreve {
  readonly companiaId: string;
  /** Con su dígito de verificación. */
  readonly nit: string;
  readonly razonSocial: string;
  readonly archivada: boolean;
}

export interface CompaniasBreves {
  /** También las archivadas: siguen siendo la de quien ya la tenía. */
  leer(contexto: ContextoEmpresa, companiaId: string): Promise<CompaniaBreve | null>;
  /** De una vez, por su id; también las archivadas. */
  varias(
    contexto: ContextoEmpresa,
    companiaIds: readonly string[],
  ): Promise<ReadonlyMap<string, CompaniaBreve>>;
  /** Las que se pueden elegir, en orden alfabético. */
  activas(
    contexto: ContextoEmpresa,
    busqueda: Busqueda,
    maximo: number,
  ): Promise<readonly CompaniaBreve[]>;
}

export const COMPANIAS_BREVES = Symbol('CompaniasBreves');
