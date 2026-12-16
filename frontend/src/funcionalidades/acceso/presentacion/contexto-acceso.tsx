import { createContext, useContext, type ReactNode } from 'react';

import type { CasosAcceso } from '../aplicacion/casos-acceso';

const ContextoAcceso = createContext<CasosAcceso | null>(null);

export interface PropiedadesProveedorAcceso {
  readonly dependencias: CasosAcceso;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorAcceso({ dependencias, children }: PropiedadesProveedorAcceso) {
  return <ContextoAcceso value={dependencias}>{children}</ContextoAcceso>;
}

export function useCasosAcceso(): CasosAcceso {
  const casos = useContext(ContextoAcceso);
  if (!casos) throw new Error('Falta <ProveedorAcceso>: inyecta los casos de uso desde app/.');
  return casos;
}
