import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { leerVista } from '@/funcionalidades/calendario';
import { PaginaNuevaReserva } from '@/funcionalidades/reservas';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { enlaceContacto } from '../navegacion/pantalla-huespedes';
import { PantallaReservas } from '../navegacion/pantalla-reservas';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

const enlaceInventario = (permisos: readonly string[]) =>
  permisos.includes('habitaciones.gestionar') ? (
    <Link to="/habitaciones" className={clasesEnlaceBoton}>
      Crear habitaciones
    </Link>
  ) : null;
const enlacePrecios = (permisos: readonly string[]) =>
  permisos.includes('tarifas.gestionar') ? (
    <Link to="/tarifas" className={clasesEnlaceBoton}>
      Poner los precios
    </Link>
  ) : null;

/** Al calendario, en los mismos días, si se vino de allá. */
function EnlaceVolver() {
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

function RutaNuevaReserva() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaReservas volver="/reservas/nueva" escribe>
      {(acceso) => (
        <PaginaNuevaReserva
          key={acceso.sede.sedeId}
          sede={acceso.sede}
          enlaceVolver={<EnlaceVolver />}
          enlaceHabitaciones={enlaceInventario(acceso.sede.permisos)}
          enlaceTarifas={enlacePrecios(acceso.sede.permisos)}
          enlaceContacto={enlaceContacto(acceso)}
          claseEnlace={clasesEnlaceSecundario}
          alPendiente={alPendiente}
          alCrear={() => void navegar({ to: '/reservas', ignoreBlocker: true })}
        />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/nueva')({
  component: RutaNuevaReserva,
});
