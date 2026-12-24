import { Link, useRouterState } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { leerVista } from '@/funcionalidades/calendario';
import { leerVistaLlegadas, type VistaLlegadas } from '@/funcionalidades/llegadas';

import { clasesEnlaceTexto } from './enlace-boton';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** La lista de llegadas de donde se salió, para volver a ella. */
    deLlegadas?: VistaLlegadas;
    /** El grupo de donde se salió. */
    deGrupo?: string;
  }
}

/** A donde se estaba: el grupo, las llegadas o el calendario, en la misma lista o los mismos días; si no, a las reservas. */
export function EnlaceVolverReservas() {
  const { delCalendario, deLlegadas, deGrupo } = useRouterState({
    select: (s) => s.location.state,
  });
  const className = `${clasesEnlaceTexto} gap-2`;
  const atras = <Icono nombre="flecha" className="rotate-180" />;
  if (deGrupo) {
    return (
      <Link to="/reservas/grupos/$grupoId" params={{ grupoId: deGrupo }} className={className}>
        {atras}
        El grupo
      </Link>
    );
  }
  if (deLlegadas) {
    return (
      <Link to="/llegadas" search={leerVistaLlegadas({ ...deLlegadas })} className={className}>
        {atras}
        Llegadas
      </Link>
    );
  }
  if (delCalendario) {
    return (
      <Link to="/calendario" search={leerVista({ ...delCalendario })} className={className}>
        {atras}
        Calendario
      </Link>
    );
  }
  return (
    <Link to="/reservas" className={className}>
      {atras}
      Reservas
    </Link>
  );
}
