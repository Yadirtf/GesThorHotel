import type { ComponentType, ReactNode } from 'react';

import type { EntradaMenu } from './entrada-menu';
import type {
  ContextoComposicion,
  DescriptorFuncionalidad,
  ProveedorFuncionalidad,
} from './descriptor-funcionalidad';

/** Partes que cada funcionalidad aporta: su fábrica de dependencias y su proveedor de contexto. */
export interface DefinicionFuncionalidad<D> {
  readonly nombre: string;
  readonly fabrica: (contexto: ContextoComposicion) => D;
  readonly Proveedor: ComponentType<{ readonly dependencias: D; readonly children: ReactNode }>;
  readonly menu?: EntradaMenu;
}

/**
 * Une fábrica y proveedor en un descriptor sin genéricos, para que app/ pueda reunir
 * funcionalidades distintas en un solo arreglo sin conocer sus dependencias.
 */
export function definirFuncionalidad<D>({
  nombre,
  fabrica,
  Proveedor,
  menu,
}: DefinicionFuncionalidad<D>): DescriptorFuncionalidad {
  return {
    nombre,
    ...(menu ? { menu } : {}),
    componer(contexto): ProveedorFuncionalidad {
      const dependencias = fabrica(contexto);
      function ProveedorCompuesto({ children }: { readonly children: ReactNode }) {
        return <Proveedor dependencias={dependencias}>{children}</Proveedor>;
      }
      ProveedorCompuesto.displayName = `Proveedor(${nombre})`;
      return ProveedorCompuesto;
    },
  };
}
