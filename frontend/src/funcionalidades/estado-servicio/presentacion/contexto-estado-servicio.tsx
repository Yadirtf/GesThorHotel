import { createContext, useContext, type ReactNode } from 'react';

import type { ConsultarEstadoServicio } from '../aplicacion/consultar-estado-servicio';

/** Casos de uso que la funcionalidad recibe ya construidos desde app/. */
export interface DependenciasEstadoServicio {
  readonly consultarEstadoServicio: ConsultarEstadoServicio;
}

const ContextoEstadoServicio = createContext<DependenciasEstadoServicio | null>(null);

export interface PropiedadesProveedorEstadoServicio {
  readonly dependencias: DependenciasEstadoServicio;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorEstadoServicio({
  dependencias,
  children,
}: PropiedadesProveedorEstadoServicio) {
  return <ContextoEstadoServicio value={dependencias}>{children}</ContextoEstadoServicio>;
}

export function useConsultarEstadoServicio(): ConsultarEstadoServicio {
  const dependencias = useContext(ContextoEstadoServicio);
  if (!dependencias) {
    throw new Error('Falta <ProveedorEstadoServicio>: inyecta el caso de uso desde app/.');
  }
  return dependencias.consultarEstadoServicio;
}
