import { createContext, useContext, type ReactNode } from 'react';

import type { CasosImportacion } from '../aplicacion/casos-importacion';
import type { CasosInventario } from '../aplicacion/casos-inventario';

interface Casos extends CasosInventario {
  /** Crear muchas de una vez desde un Excel (#78). */
  readonly importacion: CasosImportacion;
}

const ContextoInventario = createContext<Casos | null>(null);

export interface PropiedadesProveedorInventario {
  readonly dependencias: Casos;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorInventario({ dependencias, children }: PropiedadesProveedorInventario) {
  return <ContextoInventario value={dependencias}>{children}</ContextoInventario>;
}

export function useCasosInventario(): Casos {
  const casos = useContext(ContextoInventario);
  if (!casos) throw new Error('Falta <ProveedorInventario>: inyecta los casos de uso desde app/.');
  return casos;
}
