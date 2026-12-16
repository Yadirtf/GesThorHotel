import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';

import { PaginaSedes } from '@/funcionalidades/sedes';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de hacer en la ficha de una sede. Va en el historial, nunca en la URL. */
    sedeHecha?: string;
  }
}

function RutaSedes() {
  const hecho = useRouterState({ select: (s) => s.location.state.sedeHecha });
  return (
    <PantallaTrabajo volver="/sedes">
      {(acceso) => (
        <PaginaSedes
          acceso={acceso}
          hecho={typeof hecho === 'string' && hecho.length <= 200 ? hecho : undefined}
          enlaceNueva={
            <Link to="/sedes/nueva" className={clasesEnlaceBoton}>
              Agregar una sede
            </Link>
          }
          enlaceSede={(sede) => (
            <Link
              to="/sedes/$sedeId"
              params={{ sedeId: sede.sedeId }}
              className={clasesEnlaceSecundario}
              aria-label={`${sede.municipio ? 'Gestionar' : 'Completar datos de'} ${sede.nombre}`}
            >
              {sede.municipio ? 'Gestionar' : 'Completar datos'}
            </Link>
          )}
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/sedes/')({
  component: RutaSedes,
});
