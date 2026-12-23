import { createContext, useContext, type ReactNode } from 'react';

import type { ServicioCortesias } from '../aplicacion/puertos/servicio-cortesias';

const ContextoCortesias = createContext<ServicioCortesias | null>(null);

/** Punto de inyección: app/ entrega aquí lo ya construido. */
export function ProveedorCortesias({
  dependencias,
  children,
}: {
  readonly dependencias: ServicioCortesias;
  readonly children: ReactNode;
}) {
  return <ContextoCortesias value={dependencias}>{children}</ContextoCortesias>;
}

export function useCortesias(): ServicioCortesias {
  const servicio = useContext(ContextoCortesias);
  if (!servicio) throw new Error('Falta <ProveedorCortesias>: inyecta el servicio desde app/.');
  return servicio;
}
