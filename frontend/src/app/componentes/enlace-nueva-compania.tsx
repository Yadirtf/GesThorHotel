import { Link } from '@tanstack/react-router';

import type { AccesoListo } from '@/funcionalidades/acceso';

import type { ParaQueEmpresa } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from './enlace-boton';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Se registra para lo que se está llenando: al terminar se vuelve allá. */
    empresaPara?: ParaQueEmpresa | undefined;
  }
}

/** Solo quien maneja las empresas puede registrar la que falta. */
export const enlaceNuevaCompania = ({ sede }: AccesoListo, empresaPara?: ParaQueEmpresa) =>
  sede.permisos.includes('companias.gestionar') ? (
    <Link
      to="/empresas/nueva"
      state={(antes) => ({ ...antes, empresaPara })}
      className={clasesEnlaceSecundario}
    >
      Registrar empresa
    </Link>
  ) : null;

/** Las empresas del hotel, para quien las puede ver. */
export const empresasPara = (acceso: AccesoListo, para: ParaQueEmpresa) =>
  acceso.sede.permisos.includes('companias.ver')
    ? { enlaceNueva: enlaceNuevaCompania(acceso, para) }
    : null;
