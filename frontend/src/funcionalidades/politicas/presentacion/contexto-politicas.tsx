import { createContext, useContext, type ReactNode } from 'react';

import type { CasosPoliticas } from '../aplicacion/casos-politicas';

const ContextoPoliticas = createContext<CasosPoliticas | null>(null);

export interface PropiedadesProveedorPoliticas {
  readonly dependencias: CasosPoliticas;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorPoliticas({ dependencias, children }: PropiedadesProveedorPoliticas) {
  return <ContextoPoliticas value={dependencias}>{children}</ContextoPoliticas>;
}

export function useCasosPoliticas(): CasosPoliticas {
  const casos = useContext(ContextoPoliticas);
  if (!casos) throw new Error('Falta <ProveedorPoliticas>: inyecta los casos de uso desde app/.');
  return casos;
}
