import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { ConPermisoHabitaciones, PaginaNuevoTipo } from '@/funcionalidades/habitaciones';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceHabitaciones } from '../navegacion/enlace-habitaciones';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaNuevoTipo() {
  const navegar = useNavigate();
  const volverCon = (hecho: string) =>
    navegar({ to: '/habitaciones', state: { habitacionesHecho: hecho } });
  return (
    <PantallaTrabajo volver="/habitaciones/tipos/nuevo" ancho="angosta">
      {(acceso) => (
        <ConPermisoHabitaciones
          acceso={acceso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          <PaginaNuevoTipo
            key={acceso.sede.sedeId}
            sedeId={acceso.sede.sedeId}
            enlaceVolver={<EnlaceHabitaciones />}
            alCrear={(tipo) => void volverCon(`Creaste el tipo ${tipo.nombre}`)}
          />
        </ConPermisoHabitaciones>
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/habitaciones/tipos/nuevo')({
  component: RutaNuevoTipo,
});
