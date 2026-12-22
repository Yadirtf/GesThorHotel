import { createContext, useContext, type ReactNode } from 'react';

import type { CasosTarifas } from '../aplicacion/casos-tarifas';

const ContextoTarifas = createContext<CasosTarifas | null>(null);

export interface PropiedadesProveedorTarifas {
  readonly dependencias: CasosTarifas;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorTarifas({ dependencias, children }: PropiedadesProveedorTarifas) {
  return <ContextoTarifas value={dependencias}>{children}</ContextoTarifas>;
}

export function useCasosTarifas(): CasosTarifas {
  const casos = useContext(ContextoTarifas);
  if (!casos) throw new Error('Falta <ProveedorTarifas>: inyecta los casos de uso desde app/.');
  return casos;
}
