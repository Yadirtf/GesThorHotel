import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaNuevaReserva } from '@/funcionalidades/reservas';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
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

function RutaNuevaReserva() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  return (
    <PantallaReservas volver="/reservas/nueva" escribe>
      {(acceso) => (
        <PaginaNuevaReserva
          key={acceso.sede.sedeId}
          sede={acceso.sede}
          enlaceVolver={<EnlaceVolverReservas />}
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
