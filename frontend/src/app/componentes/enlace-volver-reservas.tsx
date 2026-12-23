import { Link, useRouterState } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { leerVista } from '@/funcionalidades/calendario';

import { clasesEnlaceTexto } from './enlace-boton';

/** Al calendario, en los mismos días, si se vino de allá; si no, a las reservas. */
export function EnlaceVolverReservas() {
  const vista = useRouterState({ select: (s) => s.location.state.delCalendario });
  const contenido = (
    <>
      <Icono nombre="flecha" className="rotate-180" />
      {vista ? 'Calendario' : 'Reservas'}
    </>
  );
  const className = `${clasesEnlaceTexto} gap-2`;
  return vista ? (
    <Link to="/calendario" search={leerVista({ ...vista })} className={className}>
      {contenido}
    </Link>
  ) : (
    <Link to="/reservas" className={className}>
      {contenido}
    </Link>
  );
}
