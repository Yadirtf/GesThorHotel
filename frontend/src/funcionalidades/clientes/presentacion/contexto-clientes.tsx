import { createContext, useContext, type ReactNode } from 'react';

import type { ServicioClientes } from '../aplicacion/puertos/servicio-clientes';

const ContextoClientes = createContext<ServicioClientes | null>(null);

/** Punto de inyección: app/ entrega aquí lo ya construido. */
export function ProveedorClientes({
  dependencias,
  children,
}: {
  readonly dependencias: ServicioClientes;
  readonly children: ReactNode;
}) {
  return <ContextoClientes value={dependencias}>{children}</ContextoClientes>;
}

export function useClientes(): ServicioClientes {
  const servicio = useContext(ContextoClientes);
  if (!servicio) throw new Error('Falta <ProveedorClientes>: inyecta el servicio desde app/.');
  return servicio;
}
