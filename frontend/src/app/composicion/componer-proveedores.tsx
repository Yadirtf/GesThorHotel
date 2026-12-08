import type { ReactNode } from 'react';

import type {
  ContextoComposicion,
  DescriptorFuncionalidad,
  ProveedorFuncionalidad,
} from '@/compartido/composicion';

/**
 * Construye cada funcionalidad una sola vez y anida sus proveedores en el orden del arreglo:
 * el primero queda por fuera. Devuelve un único proveedor para envolver el enrutador.
 */
export function componerProveedores(
  descriptores: readonly DescriptorFuncionalidad[],
  contexto: ContextoComposicion,
): ProveedorFuncionalidad {
  const proveedores = descriptores.map((descriptor) => descriptor.componer(contexto));
  function ProveedoresFuncionalidades({ children }: { readonly children: ReactNode }) {
    return proveedores.reduceRight<ReactNode>(
      (hijos, Proveedor) => <Proveedor>{hijos}</Proveedor>,
      children,
    );
  }
  return ProveedoresFuncionalidades;
}
