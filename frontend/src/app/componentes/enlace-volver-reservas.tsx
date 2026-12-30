import { Link, useRouterState } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { leerVista } from '@/funcionalidades/calendario';
import { leerVistaLlegadas, type VistaLlegadas } from '@/funcionalidades/llegadas';
import { leerVistaReservas, type VistaReservas } from '@/funcionalidades/reservas';

import { clasesEnlaceTexto } from './enlace-boton';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** La lista de llegadas de donde se salió, para volver a ella. */
    deLlegadas?: VistaLlegadas;
    /** Se salió del cierre del día. */
    deCierre?: boolean;
    /** El grupo de donde se salió. */
    deGrupo?: string;
    /** Cuál de las listas de reservas. */
    deReservas?: VistaReservas | undefined;
  }
}

/** En la dirección, las últimas no se dicen. */
export const busquedaDeReservas = (ver: VistaReservas): { ver?: VistaReservas } =>
  ver === 'ultimas' ? {} : { ver };

/** A donde se estaba: el grupo, el cierre del día, las llegadas o el calendario, en la misma lista o los mismos días; si no, a las reservas. */
export function EnlaceVolverReservas() {
  const { deCierre, delCalendario, deLlegadas, deGrupo, deReservas } = useRouterState({
    select: (s) => s.location.state,
  });
  const className = `${clasesEnlaceTexto} gap-2`;
  const atras = <Icono nombre="flecha" className="rotate-180" />;
  if (deGrupo) {
    return (
      <Link
        to="/reservas/grupos/$grupoId"
        params={{ grupoId: deGrupo }}
        state={deReservas ? { deReservas } : {}}
        className={className}
      >
        {atras}
        El grupo
      </Link>
    );
  }
  if (deCierre) {
    return (
      <Link to="/cierre-dia" className={className}>
        {atras}
        Cierre del día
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
    <Link
      to="/reservas"
      search={busquedaDeReservas(leerVistaReservas(deReservas))}
      className={className}
    >
      {atras}
      Reservas
    </Link>
  );
}
