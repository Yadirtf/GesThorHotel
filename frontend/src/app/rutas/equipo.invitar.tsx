import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaInvitar } from '@/funcionalidades/equipo';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaInvitar() {
  return (
    <PantallaTrabajo volver="/equipo/invitar" ancho="angosta">
      {(acceso) => (
        <PaginaInvitar
          acceso={acceso}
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

export const Route = createFileRoute('/equipo/invitar')({
  component: RutaInvitar,
});
