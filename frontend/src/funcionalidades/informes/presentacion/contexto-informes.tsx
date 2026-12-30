import { createContext, type ReactNode, useContext } from 'react';

import type { ServicioInformes } from '../aplicacion/puertos/servicio-informes';

const ContextoInformes = createContext<ServicioInformes | null>(null);

/** Punto de inyección: app/ entrega aquí el servicio ya construido. */
export function ProveedorInformes({
  dependencias,
  children,
}: {
  readonly dependencias: ServicioInformes;
  readonly children: ReactNode;
}) {
  return <ContextoInformes value={dependencias}>{children}</ContextoInformes>;
}

export function useServicioInformes(): ServicioInformes {
  const servicio = useContext(ContextoInformes);
  if (!servicio) throw new Error('Falta <ProveedorInformes>: inyecta el servicio desde app/.');
  return servicio;
}
