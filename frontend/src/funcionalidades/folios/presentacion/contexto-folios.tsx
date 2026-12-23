import { createContext, type ReactNode, useContext } from 'react';

import type { ServicioFolios } from '../aplicacion/puertos/servicio-folios';

const ContextoFolios = createContext<ServicioFolios | null>(null);

export interface PropiedadesProveedorFolios {
  readonly dependencias: ServicioFolios;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí el servicio ya construido. */
export function ProveedorFolios({ dependencias, children }: PropiedadesProveedorFolios) {
  return <ContextoFolios value={dependencias}>{children}</ContextoFolios>;
}

export function useServicioFolios(): ServicioFolios {
  const servicio = useContext(ContextoFolios);
  if (!servicio) throw new Error('Falta <ProveedorFolios>: inyecta el servicio desde app/.');
  return servicio;
}
