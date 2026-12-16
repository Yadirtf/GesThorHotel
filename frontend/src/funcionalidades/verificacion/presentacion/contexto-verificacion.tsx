import { createContext, useContext, type ReactNode } from 'react';

import type { CasosVerificacion } from '../aplicacion/casos-verificacion';

const ContextoVerificacion = createContext<CasosVerificacion | null>(null);

export interface PropiedadesProveedorVerificacion {
  readonly dependencias: CasosVerificacion;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorVerificacion({
  dependencias,
  children,
}: PropiedadesProveedorVerificacion) {
  return <ContextoVerificacion value={dependencias}>{children}</ContextoVerificacion>;
}

export function useCasosVerificacion(): CasosVerificacion {
  const casos = useContext(ContextoVerificacion);
  if (!casos)
    throw new Error('Falta <ProveedorVerificacion>: inyecta los casos de uso desde app/.');
  return casos;
}
