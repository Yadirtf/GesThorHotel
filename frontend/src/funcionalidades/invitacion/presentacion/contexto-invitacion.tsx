import { createContext, useContext, type ReactNode } from 'react';

import type { CasosInvitacion } from '../aplicacion/casos-invitacion';

const ContextoInvitacion = createContext<CasosInvitacion | null>(null);

export interface PropiedadesProveedorInvitacion {
  readonly dependencias: CasosInvitacion;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorInvitacion({ dependencias, children }: PropiedadesProveedorInvitacion) {
  return <ContextoInvitacion value={dependencias}>{children}</ContextoInvitacion>;
}

export function useCasosInvitacion(): CasosInvitacion {
  const casos = useContext(ContextoInvitacion);
  if (!casos) throw new Error('Falta <ProveedorInvitacion>: inyecta los casos de uso desde app/.');
  return casos;
}
