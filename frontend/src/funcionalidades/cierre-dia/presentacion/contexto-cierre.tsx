import { createContext, type ReactNode, useContext } from 'react';

import type { ServicioCierre } from '../aplicacion/puertos/servicio-cierre';

const ContextoCierre = createContext<ServicioCierre | null>(null);

/** Punto de inyección: app/ entrega aquí el servicio ya construido. */
export function ProveedorCierre({
  dependencias,
  children,
}: {
  readonly dependencias: ServicioCierre;
  readonly children: ReactNode;
}) {
  return <ContextoCierre value={dependencias}>{children}</ContextoCierre>;
}

export function useServicioCierre(): ServicioCierre {
  const servicio = useContext(ContextoCierre);
  if (!servicio) throw new Error('Falta <ProveedorCierre>: inyecta el servicio desde app/.');
  return servicio;
}
