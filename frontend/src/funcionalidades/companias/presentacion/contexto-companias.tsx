import { createContext, useContext, type ReactNode } from 'react';

import type { CasosCompanias } from '../aplicacion/casos-companias';

const ContextoCompanias = createContext<CasosCompanias | null>(null);

export interface PropiedadesProveedorCompanias {
  readonly dependencias: CasosCompanias;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorCompanias({ dependencias, children }: PropiedadesProveedorCompanias) {
  return <ContextoCompanias value={dependencias}>{children}</ContextoCompanias>;
}

export function useCasosCompanias(): CasosCompanias {
  const casos = useContext(ContextoCompanias);
  if (!casos) throw new Error('Falta <ProveedorCompanias>: inyecta los casos de uso desde app/.');
  return casos;
}
