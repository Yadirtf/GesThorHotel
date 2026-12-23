import { createContext, useContext, type ReactNode } from 'react';

import type { LectorOferta } from '../aplicacion/puertos/lector-oferta';

const ContextoArmador = createContext<LectorOferta | null>(null);

/** Punto de inyección: app/ entrega aquí quien lee los precios publicados. */
export function ProveedorArmador({
  dependencias,
  children,
}: {
  readonly dependencias: LectorOferta;
  readonly children: ReactNode;
}) {
  return <ContextoArmador value={dependencias}>{children}</ContextoArmador>;
}

export function useLectorOferta(): LectorOferta {
  const lector = useContext(ContextoArmador);
  if (!lector) throw new Error('Falta <ProveedorArmador>: inyecta el lector desde app/.');
  return lector;
}
