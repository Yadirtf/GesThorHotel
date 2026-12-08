import type { ComponentType, ReactNode } from 'react';

import type { ClienteHttp } from '../infraestructura/http/cliente-http';

/** Lo que app/ entrega a cada funcionalidad para construir sus adaptadores. */
export interface ContextoComposicion {
  readonly clienteHttp: ClienteHttp;
}

/** Proveedor ya armado: inyecta los casos de uso de una funcionalidad en su subárbol. */
export type ProveedorFuncionalidad = ComponentType<{ readonly children: ReactNode }>;

/**
 * Lo que cada funcionalidad exporta como `funcionalidad` desde su composicion.ts.
 * app/ descubre los descriptores solo, así que agregar una funcionalidad no toca app/.
 */
export interface DescriptorFuncionalidad {
  /** Nombre único, igual a la carpeta de la funcionalidad. Fija el orden de anidación. */
  readonly nombre: string;
  /** Construye adaptadores y casos de uso una sola vez y devuelve el proveedor que los inyecta. */
  readonly componer: (contexto: ContextoComposicion) => ProveedorFuncionalidad;
}
