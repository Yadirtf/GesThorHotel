import type { ReactNode } from 'react';

import type { Permiso } from '@/compartido/dominio/roles';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

/** Solo quien recibe huéspedes ve sus datos; el contacto del hotel lo pone el dueño. */
export function ConPermisoHuespedes({
  acceso,
  permiso = 'huespedes.gestionar',
  enlaceInicio,
  children,
}: {
  readonly acceso: AccesoListo;
  readonly permiso?: Permiso;
  readonly enlaceInicio: ReactNode;
  readonly children: ReactNode;
}) {
  if (acceso.sede.permisos.includes(permiso)) return children;
  const delDueno = permiso === 'huespedes.configurar';
  return (
    <EstadoVacio
      nivel={1}
      icono={delDueno ? 'escudo' : 'usuario'}
      titulo={delDueno ? 'El contacto lo pone el dueño' : 'Los huéspedes los atiende recepción'}
      descripcion={
        delDueno
          ? 'Pídele que entre con su cuenta y lo escriba.'
          : 'Tu rol no necesita ver sus datos personales.'
      }
      accion={enlaceInicio}
    />
  );
}
