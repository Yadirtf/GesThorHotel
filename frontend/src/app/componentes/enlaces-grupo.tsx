import { Link, useRouterState } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import {
  type GrupoDeReserva,
  leerVistaReservas,
  nombreGrupo,
  type VistaReservas,
} from '@/funcionalidades/reservas';

import { clasesEnlaceBoton, clasesEnlaceSecundario, clasesEnlaceTexto } from './enlace-boton';

/** En una lista hay muchos iguales: el nombre accesible dice a cuál lleva. */
export const EnlaceGrupo = ({
  grupo,
  deReservas,
}: {
  readonly grupo: GrupoDeReserva;
  /** La lista de donde se sale, si no es la de grupos. */
  readonly deReservas?: VistaReservas;
}) => (
  <Link
    to="/reservas/grupos/$grupoId"
    params={{ grupoId: grupo.grupoId }}
    state={deReservas ? { deReservas } : {}}
    className={clasesEnlaceSecundario}
    aria-label={`Ver el grupo: ${nombreGrupo(grupo)}`}
  >
    Ver el grupo
  </Link>
);

export const EnlaceNuevoGrupo = ({ texto }: { readonly texto: string }) => (
  <Link to="/reservas/grupos/nuevo" className={clasesEnlaceBoton}>
    {texto}
  </Link>
);

/** Guardar habitaciones sin venderlas: para un grupo nuevo o para el que se dé. */
export const EnlaceApartar = ({
  grupoId,
  alTocar,
}: {
  readonly grupoId?: string;
  readonly alTocar?: () => void;
}) =>
  grupoId ? (
    <Link
      to="/reservas/grupos/$grupoId/apartar"
      params={{ grupoId }}
      className={clasesEnlaceSecundario}
      onClick={alTocar}
    >
      Apartar habitaciones
    </Link>
  ) : (
    <Link to="/reservas/grupos/apartar" className={clasesEnlaceSecundario} onClick={alTocar}>
      Apartar habitaciones
    </Link>
  );

/** Volver reservas lo que el grupo tiene apartado. */
export const EnlaceConfirmar = ({
  grupoId,
  bloqueoId,
  nombre,
}: {
  readonly grupoId: string;
  readonly bloqueoId: string;
  readonly nombre: string;
}) => (
  <Link
    to="/reservas/grupos/$grupoId/confirmar/$bloqueoId"
    params={{ grupoId, bloqueoId }}
    className={clasesEnlaceBoton}
    aria-label={nombre}
  >
    Confirmar
  </Link>
);

export const EnlaceListaGrupos = ({ texto }: { readonly texto: string }) => (
  <Link to="/reservas" search={{ ver: 'grupos' }} className={clasesEnlaceSecundario}>
    {texto}
  </Link>
);

/** Atrás, al grupo al que se le agrega. */
export const VolverAlGrupo = ({ grupoId }: { readonly grupoId: string }) => (
  <Link
    to="/reservas/grupos/$grupoId"
    params={{ grupoId }}
    className={`${clasesEnlaceTexto} gap-2`}
  >
    <Icono nombre="flecha" className="rotate-180" />
    El grupo
  </Link>
);

/** Atrás, a la lista de grupos o a la de sin anticipo, si se venía de ella. */
export function VolverAGrupos() {
  const deReservas = useRouterState({ select: (s) => s.location.state.deReservas });
  const sinAnticipo = leerVistaReservas(deReservas) === 'sin-anticipo';
  return (
    <Link
      to="/reservas"
      search={{ ver: sinAnticipo ? 'sin-anticipo' : 'grupos' }}
      className={`${clasesEnlaceTexto} gap-2`}
    >
      <Icono nombre="flecha" className="rotate-180" />
      {sinAnticipo ? 'Sin anticipo' : 'Grupos'}
    </Link>
  );
}
