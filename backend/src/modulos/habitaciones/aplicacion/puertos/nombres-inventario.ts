import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

/** Cómo se llaman hoy los pisos y tipos de habitación, por id, en las sedes a las que entra quien pide (#67). */
export interface NombresInventario {
  leer(contexto: ContextoEmpresa): Promise<ReadonlyMap<string, string>>;
}

export const NOMBRES_INVENTARIO = Symbol('NombresInventario');
