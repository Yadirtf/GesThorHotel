import type { ReactNode } from 'react';

import { ProveedorEstadoServicio } from '@/funcionalidades/estado-servicio/composicion';

import type { Dependencias } from '../dependencias';

export interface PropiedadesProveedorDependencias {
  readonly dependencias: Dependencias;
  readonly children: ReactNode;
}

/**
 * Inyecta en cada funcionalidad sus casos de uso mediante el contexto React que
 * la propia funcionalidad expone. Al agregar una funcionalidad, se anida aquí.
 */
export function ProveedorDependencias({
  dependencias,
  children,
}: PropiedadesProveedorDependencias) {
  return (
    <ProveedorEstadoServicio consultarEstadoServicio={dependencias.consultarEstadoServicio}>
      {children}
    </ProveedorEstadoServicio>
  );
}
