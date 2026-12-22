import { Link } from '@tanstack/react-router';

import { ConPermisoReservas } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo, type PropiedadesPantallaTrabajo } from './pantalla-trabajo';

/** Marco de las pantallas de reservas: con sesión, sede y permiso para reservar. */
export function PantallaReservas({ children, ...marco }: PropiedadesPantallaTrabajo) {
  return (
    <PantallaTrabajo {...marco}>
      {(acceso) => (
        <ConPermisoReservas
          acceso={acceso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          {children(acceso)}
        </ConPermisoReservas>
      )}
    </PantallaTrabajo>
  );
}
