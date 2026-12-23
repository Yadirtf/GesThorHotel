import { createContext, type ReactNode, useContext } from 'react';

import type { ServicioCalendario } from '../aplicacion/puertos/servicio-calendario';

const ContextoCalendario = createContext<ServicioCalendario | null>(null);

export interface PropiedadesProveedorCalendario {
  readonly dependencias: ServicioCalendario;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí el servicio ya construido. */
export function ProveedorCalendario({ dependencias, children }: PropiedadesProveedorCalendario) {
  return <ContextoCalendario value={dependencias}>{children}</ContextoCalendario>;
}

export function useServicioCalendario(): ServicioCalendario {
  const servicio = useContext(ContextoCalendario);
  if (!servicio) throw new Error('Falta <ProveedorCalendario>: inyecta el servicio desde app/.');
  return servicio;
}
