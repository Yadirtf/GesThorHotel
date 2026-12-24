import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** De esas compañías, a cuáles se les fía (#94). Ni el plazo ni el tope: eso solo lo ve quien las gestiona. */
export interface CompaniasConCredito {
  leer(contexto: ContextoEmpresa, companiaIds: readonly string[]): Promise<ReadonlySet<string>>;
}

export const COMPANIAS_CON_CREDITO = Symbol('CompaniasConCredito');
