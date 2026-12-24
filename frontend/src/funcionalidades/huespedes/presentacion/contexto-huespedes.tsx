import { createContext, type ReactNode, useContext } from 'react';

import type { CasosHuespedes } from '../aplicacion/casos-huespedes';
import type { CamaraCodigos } from '../aplicacion/puertos/camara-codigos';

export interface DependenciasHuespedes extends CasosHuespedes {
  /** null si este equipo no puede usar la cámara. */
  readonly camara: CamaraCodigos | null;
}

const ContextoHuespedes = createContext<DependenciasHuespedes | null>(null);

export interface PropiedadesProveedorHuespedes {
  readonly dependencias: DependenciasHuespedes;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí los casos de uso ya construidos. */
export function ProveedorHuespedes({ dependencias, children }: PropiedadesProveedorHuespedes) {
  return <ContextoHuespedes value={dependencias}>{children}</ContextoHuespedes>;
}

export function useCasosHuespedes(): DependenciasHuespedes {
  const casos = useContext(ContextoHuespedes);
  if (!casos) {
    throw new Error('Falta <ProveedorHuespedes>: inyecta los casos de uso desde app/.');
  }
  return casos;
}
