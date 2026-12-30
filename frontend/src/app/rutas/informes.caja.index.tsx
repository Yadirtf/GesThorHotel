import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaInformeCaja } from '@/funcionalidades/caja';
import { leerPeriodo, type PeriodoPedido } from '@/funcionalidades/informes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { SeccionesInformes } from '../componentes/secciones-informes';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaInformeCaja() {
  const pedido = Route.useSearch();
  const navegar = useNavigate();
  return (
    <PantallaTrabajo volver="/informes/caja" ancho="ancha">
      {({ sede }) => (
        <PaginaInformeCaja
          key={sede.sedeId}
          sede={sede}
          pedido={pedido}
          alCambiar={(search) =>
            void navegar({ to: '/informes/caja', search, replace: true, resetScroll: false })
          }
          secciones={<SeccionesInformes />}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
          enlaceCaja={(turnoId, etiqueta) => (
            <Link
              to="/informes/caja/$turnoId"
              params={{ turnoId }}
              // Para volver a las mismas fechas.
              search={pedido}
              state={{ deInformeCaja: true }}
              aria-label={etiqueta}
              className={clasesEnlaceSecundario}
            >
              Ver caja
            </Link>
          )}
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/informes/caja/')({
  validateSearch: (busqueda: Record<string, unknown>): PeriodoPedido => leerPeriodo(busqueda),
  component: RutaInformeCaja,
});
