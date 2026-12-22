import { createContext, useContext, type ReactNode } from 'react';

import type { CasosInventario } from '../aplicacion/casos-inventario';

const ContextoInventario = createContext<CasosInventario | null>(null);

export interface PropiedadesProveedorInventario {
  readonly dependencias: CasosInventario;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorInventario({ dependencias, children }: PropiedadesProveedorInventario) {
  return <ContextoInventario value={dependencias}>{children}</ContextoInventario>;
}

export function useCasosInventario(): CasosInventario {
  const casos = useContext(ContextoInventario);
  if (!casos) throw new Error('Falta <ProveedorInventario>: inyecta los casos de uso desde app/.');
  return casos;
}
