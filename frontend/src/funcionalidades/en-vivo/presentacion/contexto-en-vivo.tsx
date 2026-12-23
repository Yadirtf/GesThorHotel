import { createContext, type ReactNode, useContext } from 'react';

import type { CanalEnVivo } from '../aplicacion/puertos/canal-en-vivo';

const ContextoEnVivo = createContext<CanalEnVivo | null>(null);

export interface PropiedadesProveedorEnVivo {
  readonly dependencias: CanalEnVivo;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí el canal ya construido. */
export function ProveedorEnVivo({ dependencias, children }: PropiedadesProveedorEnVivo) {
  return <ContextoEnVivo value={dependencias}>{children}</ContextoEnVivo>;
}

export function useCanalEnVivo(): CanalEnVivo {
  const canal = useContext(ContextoEnVivo);
  if (!canal) throw new Error('Falta <ProveedorEnVivo>: inyecta el canal desde app/.');
  return canal;
}
