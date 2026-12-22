import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { ConPermisoHabitaciones, PaginaTipo } from '@/funcionalidades/habitaciones';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceHabitaciones } from '../navegacion/enlace-habitaciones';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { destinoSeguro } from '../navegacion/volver';

function RutaTipo() {
  const { tipoId } = Route.useParams();
  const navegar = useNavigate();
  const volverCon = (hecho: string) =>
    navegar({ to: '/habitaciones', state: { habitacionesHecho: hecho } });
  return (
    <PantallaTrabajo volver={destinoSeguro(`/habitaciones/tipos/${tipoId}`)} ancho="angosta">
      {(acceso) => (
        <ConPermisoHabitaciones
          acceso={acceso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          <PaginaTipo
            key={`${acceso.sede.sedeId}-${tipoId}`}
            sedeId={acceso.sede.sedeId}
            enlaceVolver={<EnlaceHabitaciones />}
            tipoId={tipoId}
            alTerminar={(hecho) => void volverCon(hecho)}
          />
        </ConPermisoHabitaciones>
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/habitaciones/tipos/$tipoId')({
  component: RutaTipo,
});
