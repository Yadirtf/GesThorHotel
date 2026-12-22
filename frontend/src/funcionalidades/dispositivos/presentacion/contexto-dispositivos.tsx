import { createContext, useContext, type ReactNode } from 'react';

import type { CasosDispositivos } from '../aplicacion/casos-dispositivos';

const ContextoDispositivos = createContext<CasosDispositivos | null>(null);

export interface PropiedadesProveedorDispositivos {
  readonly dependencias: CasosDispositivos;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorDispositivos({
  dependencias,
  children,
}: PropiedadesProveedorDispositivos) {
  return <ContextoDispositivos value={dependencias}>{children}</ContextoDispositivos>;
}

export function useCasosDispositivos(): CasosDispositivos {
  const casos = useContext(ContextoDispositivos);
  if (!casos)
    throw new Error('Falta <ProveedorDispositivos>: inyecta los casos de uso desde app/.');
  return casos;
}
