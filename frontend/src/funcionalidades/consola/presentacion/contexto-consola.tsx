import { createContext, useContext, type ReactNode } from 'react';

import type { CasosConsola } from '../aplicacion/casos-consola';

const ContextoConsola = createContext<CasosConsola | null>(null);

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorConsola({
  dependencias,
  children,
}: {
  readonly dependencias: CasosConsola;
  readonly children: ReactNode;
}) {
  return <ContextoConsola value={dependencias}>{children}</ContextoConsola>;
}

export function useCasosConsola(): CasosConsola {
  const casos = useContext(ContextoConsola);
  if (!casos) throw new Error('Falta <ProveedorConsola>: inyecta los casos de uso desde app/.');
  return casos;
}
