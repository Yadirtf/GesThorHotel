import { createContext, useContext, type ReactNode } from 'react';

import type { RegistrarEmpresa } from '../aplicacion/registrar-empresa';

/** Casos de uso que la funcionalidad recibe ya construidos desde app/. */
export interface DependenciasRegistro {
  readonly registrarEmpresa: RegistrarEmpresa;
}

const ContextoRegistro = createContext<DependenciasRegistro | null>(null);

export interface PropiedadesProveedorRegistro {
  readonly dependencias: DependenciasRegistro;
  readonly children: ReactNode;
}

/** Punto de inyección: app/ entrega aquí el caso de uso ya construido. */
export function ProveedorRegistro({ dependencias, children }: PropiedadesProveedorRegistro) {
  return <ContextoRegistro value={dependencias}>{children}</ContextoRegistro>;
}

export function useRegistrarEmpresa(): RegistrarEmpresa {
  const dependencias = useContext(ContextoRegistro);
  if (!dependencias) {
    throw new Error('Falta <ProveedorRegistro>: inyecta el caso de uso desde app/.');
  }
  return dependencias.registrarEmpresa;
}
