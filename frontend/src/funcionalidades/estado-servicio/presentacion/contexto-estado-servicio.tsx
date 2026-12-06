import { createContext, useContext, type ReactNode } from 'react';

import type { ConsultarEstadoServicio } from '../aplicacion/consultar-estado-servicio';

const ContextoConsultarEstadoServicio = createContext<ConsultarEstadoServicio | null>(null);

export interface PropiedadesProveedorEstadoServicio {
  readonly consultarEstadoServicio: ConsultarEstadoServicio;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí el caso de uso ya construido. */
export function ProveedorEstadoServicio({
  consultarEstadoServicio,
  children,
}: PropiedadesProveedorEstadoServicio) {
  return (
    <ContextoConsultarEstadoServicio value={consultarEstadoServicio}>
      {children}
    </ContextoConsultarEstadoServicio>
  );
}

export function useConsultarEstadoServicio(): ConsultarEstadoServicio {
  const consultar = useContext(ContextoConsultarEstadoServicio);
  if (!consultar) {
    throw new Error('Falta <ProveedorEstadoServicio>: inyecta el caso de uso desde app/.');
  }
  return consultar;
}
