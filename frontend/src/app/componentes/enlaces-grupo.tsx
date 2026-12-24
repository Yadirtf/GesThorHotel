import { Link } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { type GrupoDeReserva, nombreGrupo } from '@/funcionalidades/reservas';

import { clasesEnlaceBoton, clasesEnlaceSecundario, clasesEnlaceTexto } from './enlace-boton';

/** En una lista hay muchos iguales: el nombre accesible dice a cuál lleva. */
export const EnlaceGrupo = ({ grupo }: { readonly grupo: GrupoDeReserva }) => (
  <Link
    to="/reservas/grupos/$grupoId"
    params={{ grupoId: grupo.grupoId }}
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

/** Atrás, a la lista de grupos. */
export const VolverAGrupos = () => (
  <Link to="/reservas" search={{ ver: 'grupos' }} className={`${clasesEnlaceTexto} gap-2`}>
    <Icono nombre="flecha" className="rotate-180" />
    Grupos
  </Link>
);
