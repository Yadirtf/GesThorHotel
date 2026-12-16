import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaMiembro } from '@/funcionalidades/equipo';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { destinoSeguro } from '../navegacion/volver';

function RutaMiembro() {
  const { miembroId } = Route.useParams();
  return (
    <PantallaTrabajo volver={destinoSeguro(`/equipo/${miembroId}`)} ancho="angosta">
      {(acceso) => (
        <PaginaMiembro
          key={miembroId}
          acceso={acceso}
          miembroId={miembroId}
          enlaceEquipo={
            <Link to="/equipo" className={clasesEnlaceSecundario}>
              Volver a Tu equipo
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/equipo/$miembroId')({
  component: RutaMiembro,
});
