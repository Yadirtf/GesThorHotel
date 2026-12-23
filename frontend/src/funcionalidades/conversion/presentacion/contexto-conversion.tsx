import { createContext, type ReactNode, useContext } from 'react';

import type { CasosConversion } from '../aplicacion/casos-conversion';

const ContextoConversion = createContext<CasosConversion | null>(null);

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorConversion({
  dependencias,
  children,
}: {
  readonly dependencias: CasosConversion;
  readonly children: ReactNode;
}) {
  return <ContextoConversion value={dependencias}>{children}</ContextoConversion>;
}

export function useCasosConversion(): CasosConversion {
  const casos = useContext(ContextoConversion);
  if (!casos) throw new Error('Falta <ProveedorConversion>: inyecta los casos de uso desde app/.');
  return casos;
}

/** Suma uno a un paso del armador. No falla ni demora nada. */
export const useContarPaso = (): CasosConversion['contar'] => useCasosConversion().contar;
