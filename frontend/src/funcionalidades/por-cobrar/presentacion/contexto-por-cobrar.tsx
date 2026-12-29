import { createContext, type ReactNode, useContext } from 'react';

import type { ServicioPorCobrar } from '../aplicacion/puertos/servicio-por-cobrar';

const ContextoPorCobrar = createContext<ServicioPorCobrar | null>(null);

/** Punto de inyección: app/ entrega aquí el servicio ya construido. */
export const ProveedorPorCobrar = ({
  dependencias,
  children,
}: {
  readonly dependencias: ServicioPorCobrar;
  readonly children: ReactNode;
}) => <ContextoPorCobrar value={dependencias}>{children}</ContextoPorCobrar>;

export function useServicioPorCobrar(): ServicioPorCobrar {
  const servicio = useContext(ContextoPorCobrar);
  if (!servicio) throw new Error('Falta <ProveedorPorCobrar>: inyecta el servicio desde app/.');
  return servicio;
}
