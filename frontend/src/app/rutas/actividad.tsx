import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { type Filtros, leerFiltros, PaginaActividad } from '@/funcionalidades/actividad';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaActividad() {
  const filtros = Route.useSearch();
  const navegar = useNavigate();
  return (
    <PantallaTrabajo volver="/actividad">
      {(acceso) => (
        <PaginaActividad
          acceso={acceso}
          filtros={filtros}
          alFiltrar={(nuevos) =>
            void navegar({ to: '/actividad', search: nuevos, replace: true, resetScroll: false })
          }
          enlaceFicha={(huespedId) => (
            <Link
              to="/huespedes/$huespedId"
              params={{ huespedId }}
              className={clasesEnlaceSecundario}
            >
              Ver ficha
            </Link>
          )}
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

export const Route = createFileRoute('/actividad')({
  // En la dirección para que volver de una ficha o recargar deje todo igual.
  validateSearch: (busqueda: Record<string, unknown>): Filtros => leerFiltros(busqueda),
  component: RutaActividad,
});
