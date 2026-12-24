import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaCaja } from '@/funcionalidades/caja';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaCaja() {
  return (
    <PantallaTrabajo volver="/caja">
      {({ sede }) => (
        <PaginaCaja
          key={sede.sedeId}
          sede={sede}
          enlaceCerrar={(turnoId, texto, principal) => (
            <Link
              to="/caja/$turnoId/cerrar"
              params={{ turnoId }}
              className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
            >
              {texto}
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

export const Route = createFileRoute('/caja/')({ component: RutaCaja });
