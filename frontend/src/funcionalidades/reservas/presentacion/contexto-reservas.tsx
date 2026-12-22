import { createContext, type ReactNode, useContext } from 'react';

import type { ServicioReservas } from '../aplicacion/puertos/servicio-reservas';

const ContextoReservas = createContext<ServicioReservas | null>(null);

export interface PropiedadesProveedorReservas {
  readonly dependencias: ServicioReservas;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí el servicio ya construido. */
export function ProveedorReservas({ dependencias, children }: PropiedadesProveedorReservas) {
  return <ContextoReservas value={dependencias}>{children}</ContextoReservas>;
}

export function useServicioReservas(): ServicioReservas {
  const servicio = useContext(ContextoReservas);
  if (!servicio) throw new Error('Falta <ProveedorReservas>: inyecta el servicio desde app/.');
  return servicio;
}
