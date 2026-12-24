import { Link } from '@tanstack/react-router';

import type { AccesoListo } from '@/funcionalidades/acceso';

import { clasesEnlaceSecundario } from './enlace-boton';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Se registra para la reserva que se está llenando: al terminar se vuelve a ella. */
    paraReserva?: boolean;
  }
}

/** Solo quien maneja las empresas puede registrar la que falta. */
export const enlaceNuevaCompania = ({ sede }: AccesoListo, paraReserva = false) =>
  sede.permisos.includes('companias.gestionar') ? (
    <Link
      to="/empresas/nueva"
      state={(antes) => ({ ...antes, paraReserva })}
      className={clasesEnlaceSecundario}
    >
      Registrar empresa
    </Link>
  ) : null;
