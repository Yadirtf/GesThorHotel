import { createContext, useContext, type ReactNode } from 'react';

import type { CasosPin } from '../aplicacion/casos-pin';

const ContextoPin = createContext<CasosPin | null>(null);

export interface PropiedadesProveedorPin {
  readonly dependencias: CasosPin;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorPin({ dependencias, children }: PropiedadesProveedorPin) {
  return <ContextoPin value={dependencias}>{children}</ContextoPin>;
}

export function useCasosPin(): CasosPin {
  const casos = useContext(ContextoPin);
  if (!casos) throw new Error('Falta <ProveedorPin>: inyecta los casos de uso desde app/.');
  return casos;
}
