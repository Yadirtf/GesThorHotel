import { createContext, useContext, type ReactNode } from 'react';

import type { ServicioPago } from '../aplicacion/puertos/servicio-pago';

const ContextoPago = createContext<ServicioPago | null>(null);

/** Punto de inyección: app/ entrega aquí lo ya construido. */
export function ProveedorPago({
  dependencias,
  children,
}: {
  readonly dependencias: ServicioPago;
  readonly children: ReactNode;
}) {
  return <ContextoPago value={dependencias}>{children}</ContextoPago>;
}

export function useServicioPago(): ServicioPago {
  const servicio = useContext(ContextoPago);
  if (!servicio) throw new Error('Falta <ProveedorPago>: inyecta el servicio desde app/.');
  return servicio;
}
