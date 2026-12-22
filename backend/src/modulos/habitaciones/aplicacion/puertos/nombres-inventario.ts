import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Cómo se llaman hoy los pisos y tipos de habitación, por id, en esas sedes de la empresa (#67). También las desactivadas:
 * quien pide ya comprobó que puede ver su historial. */
export interface NombresInventario {
  leer(contexto: ContextoEmpresa, sedes: readonly string[]): Promise<ReadonlyMap<string, string>>;
}

export const NOMBRES_INVENTARIO = Symbol('NombresInventario');
