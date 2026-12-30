import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { leerPeriodo, PaginaOcupacion, type PeriodoPedido } from '@/funcionalidades/informes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { SeccionesInformes } from '../componentes/secciones-informes';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaOcupacion() {
  const pedido = Route.useSearch();
  const navegar = useNavigate();
  const ir = (search: PeriodoPedido, replace: boolean) =>
    void navegar({ to: '/informes', search, replace, resetScroll: false });
  return (
    <PantallaTrabajo volver="/informes" ancho="ancha">
      {({ sede }) => (
        <PaginaOcupacion
          key={sede.sedeId}
          sede={sede}
          pedido={pedido}
          alCambiar={(nuevo) => {
            ir(nuevo, true);
          }}
          alEntrar={(nuevo) => {
            ir(nuevo, false);
          }}
          secciones={<SeccionesInformes />}
          enlaces={{
            agregarHabitaciones: sede.permisos.includes('habitaciones.gestionar') ? (
              <Link to="/habitaciones/agregar" className={clasesEnlaceSecundario}>
                Agregar habitaciones
              </Link>
            ) : null,
            nuevaReserva: sede.permisos.includes('reservas.gestionar') ? (
              <Link to="/reservas/nueva" className={clasesEnlaceSecundario}>
                Nueva reserva
              </Link>
            ) : null,
          }}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/informes/')({
  // En la dirección para que recargar o compartir deje las mismas fechas.
  validateSearch: (busqueda: Record<string, unknown>): PeriodoPedido => leerPeriodo(busqueda),
  component: RutaOcupacion,
});
