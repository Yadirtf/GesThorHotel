import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

/** Solo quien gestiona las habitaciones de la sede ve su pantalla; a los demás se les dice a quién pedirle. */
export function ConPermisoHabitaciones({
  acceso,
  enlaceInicio,
  children,
}: {
  readonly acceso: AccesoListo;
  readonly enlaceInicio: ReactNode;
  readonly children: ReactNode;
}) {
  if (acceso.sede.permisos.includes('habitaciones.gestionar')) return children;
  return (
    <EstadoVacio
      nivel={1}
      icono="cama"
      titulo="Las habitaciones las organiza el administrador"
      descripcion="Si falta una o hay un dato por corregir, pídeselo."
      accion={enlaceInicio}
    />
  );
}
