import { createContext, useContext, type ReactNode } from 'react';

import type { CasosSedes } from '../aplicacion/casos-sedes';

const ContextoSedes = createContext<CasosSedes | null>(null);

export interface PropiedadesProveedorSedes {
  readonly dependencias: CasosSedes;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorSedes({ dependencias, children }: PropiedadesProveedorSedes) {
  return <ContextoSedes value={dependencias}>{children}</ContextoSedes>;
}

export function useCasosSedes(): CasosSedes {
  const casos = useContext(ContextoSedes);
  if (!casos) throw new Error('Falta <ProveedorSedes>: inyecta los casos de uso desde app/.');
  return casos;
}
