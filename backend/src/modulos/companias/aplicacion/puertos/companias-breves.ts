import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Busqueda } from '../../dominio/busqueda';

/** Lo que basta para reconocerla: ni su contacto ni su crédito. */
export interface CompaniaBreve {
  readonly companiaId: string;
  /** Con su dígito de verificación. null para quien da soporte: el de una persona es su cédula (ADR-0044). */
  readonly nit: string | null;
  readonly razonSocial: string;
  readonly archivada: boolean;
}

/** La que alguien del hotel va a elegir: siempre con su NIT. */
export type CompaniaOfrecida = CompaniaBreve & { readonly nit: string };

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
  ): Promise<readonly CompaniaOfrecida[]>;
}

export const COMPANIAS_BREVES = Symbol('CompaniasBreves');
