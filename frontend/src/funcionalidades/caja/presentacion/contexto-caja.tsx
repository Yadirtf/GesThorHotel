import { createContext, type ReactNode, useContext } from 'react';

import type { ServicioCaja } from '../aplicacion/puertos/servicio-caja';

const ContextoCaja = createContext<ServicioCaja | null>(null);

export interface PropiedadesProveedorCaja {
  readonly dependencias: ServicioCaja;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí el servicio ya construido. */
export function ProveedorCaja({ dependencias, children }: PropiedadesProveedorCaja) {
  return <ContextoCaja value={dependencias}>{children}</ContextoCaja>;
}

export function useServicioCaja(): ServicioCaja {
  const servicio = useContext(ContextoCaja);
  if (!servicio) throw new Error('Falta <ProveedorCaja>: inyecta el servicio desde app/.');
  return servicio;
}
