import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaCerrar } from '@/funcionalidades/caja';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

function RutaCerrarCaja() {
  const { turnoId } = Route.useParams();
  const alPendiente = useSalidaConAviso(
    'Aún no has cerrado la caja. ¿Salir y perder lo que contaste?',
  );
  return (
    <PantallaTrabajo volver={`/caja/${turnoId}/cerrar`} ancho="angosta">
      {({ sede }) => (
        <PaginaCerrar
          key={`${sede.sedeId}-${turnoId}`}
          {...{ sede, turnoId, alPendiente }}
          enlaceCaja={
            <Link to="/caja" className={clasesEnlaceSecundario}>
              Volver a Caja
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/caja/$turnoId/cerrar')({ component: RutaCerrarCaja });
