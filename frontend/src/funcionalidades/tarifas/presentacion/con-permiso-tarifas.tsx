import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

/** Solo quien define los precios de la sede ve su pantalla; a los demás se les dice a quién pedirle. */
export function ConPermisoTarifas({
  acceso,
  enlaceInicio,
  children,
}: {
  readonly acceso: AccesoListo;
  readonly enlaceInicio: ReactNode;
  readonly children: ReactNode;
}) {
  if (acceso.sede.permisos.includes('tarifas.gestionar')) return children;
  return (
    <EstadoVacio
      nivel={1}
      icono="etiqueta"
      titulo="Los precios los define el administrador"
      descripcion="Si hay uno por corregir, pídeselo."
      accion={enlaceInicio}
    />
  );
}
