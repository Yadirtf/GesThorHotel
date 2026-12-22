import { createContext, type ReactNode, useContext } from 'react';

import type { CasosHuespedes } from '../aplicacion/casos-huespedes';

const ContextoHuespedes = createContext<CasosHuespedes | null>(null);

export interface PropiedadesProveedorHuespedes {
  readonly dependencias: CasosHuespedes;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorHuespedes({ dependencias, children }: PropiedadesProveedorHuespedes) {
  return <ContextoHuespedes value={dependencias}>{children}</ContextoHuespedes>;
}

export function useCasosHuespedes(): CasosHuespedes {
  const casos = useContext(ContextoHuespedes);
  if (!casos) {
    throw new Error('Falta <ProveedorHuespedes>: inyecta los casos de uso desde app/.');
  }
  return casos;
}
