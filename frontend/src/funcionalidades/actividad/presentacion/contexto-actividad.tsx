import { createContext, useContext, type ReactNode } from 'react';

import type { ServicioActividad } from '../aplicacion/puertos/servicio-actividad';

const ContextoActividad = createContext<ServicioActividad | null>(null);

/** Punto de inyección: app/ entrega aquí el servicio ya construido. */
export function ProveedorActividad({
  dependencias,
  children,
}: {
  readonly dependencias: ServicioActividad;
  readonly children: ReactNode;
}) {
  return <ContextoActividad value={dependencias}>{children}</ContextoActividad>;
}

export function useServicioActividad(): ServicioActividad {
  const servicio = useContext(ContextoActividad);
  if (!servicio) throw new Error('Falta <ProveedorActividad>: inyecta el servicio desde app/.');
  return servicio;
}
