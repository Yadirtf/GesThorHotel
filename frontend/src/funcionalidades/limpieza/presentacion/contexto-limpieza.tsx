import { createContext, useContext, type ReactNode } from 'react';

import type { CasosLimpieza } from '../aplicacion/casos-limpieza';

const ContextoLimpieza = createContext<CasosLimpieza | null>(null);

export interface PropiedadesProveedorLimpieza {
  readonly dependencias: CasosLimpieza;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorLimpieza({ dependencias, children }: PropiedadesProveedorLimpieza) {
  return <ContextoLimpieza value={dependencias}>{children}</ContextoLimpieza>;
}

export function useCasosLimpieza(): CasosLimpieza {
  const casos = useContext(ContextoLimpieza);
  if (!casos) throw new Error('Falta <ProveedorLimpieza>: inyecta los casos de uso desde app/.');
  return casos;
}
