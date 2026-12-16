import { createContext, useContext, type ReactNode } from 'react';

import type { CasosEquipo } from '../aplicacion/casos-equipo';

const ContextoEquipo = createContext<CasosEquipo | null>(null);

export interface PropiedadesProveedorEquipo {
  readonly dependencias: CasosEquipo;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorEquipo({ dependencias, children }: PropiedadesProveedorEquipo) {
  return <ContextoEquipo value={dependencias}>{children}</ContextoEquipo>;
}

export function useCasosEquipo(): CasosEquipo {
  const casos = useContext(ContextoEquipo);
  if (!casos) throw new Error('Falta <ProveedorEquipo>: inyecta los casos de uso desde app/.');
  return casos;
}
