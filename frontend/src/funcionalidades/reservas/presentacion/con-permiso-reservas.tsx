import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

/** Solo quien atiende reservas las ve: llevan nombres de huéspedes. */
export function ConPermisoReservas({
  acceso,
  enlaceInicio,
  children,
}: {
  readonly acceso: AccesoListo;
  readonly enlaceInicio: ReactNode;
  readonly children: ReactNode;
}) {
  if (acceso.sede.permisos.includes('reservas.gestionar')) return children;
  return (
    <EstadoVacio
      nivel={1}
      icono="calendario"
      titulo="Las reservas las atiende recepción"
      descripcion="Si necesitas hacer una, pídeselo al administrador."
      accion={enlaceInicio}
    />
  );
}
