import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

/** Solo quien maneja las empresas ve estas pantallas; a los demás se les dice a quién pedirle. */
export function ConPermisoCompanias({
  acceso,
  enlaceInicio,
  children,
}: {
  readonly acceso: AccesoListo;
  readonly enlaceInicio: ReactNode;
  readonly children: ReactNode;
}) {
  if (acceso.sede.permisos.includes('companias.gestionar')) return children;
  return (
    <EstadoVacio
      nivel={1}
      icono="maletin"
      titulo="Las empresas las maneja el administrador"
      descripcion="Si hay que registrar una o cambiar sus datos, pídeselo."
      accion={enlaceInicio}
    />
  );
}
