import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaDispositivos } from '@/funcionalidades/dispositivos';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaDispositivos() {
  return (
    <PantallaTrabajo volver="/equipo/dispositivos" ancho="angosta">
      {(acceso) => (
        <PaginaDispositivos
          key={acceso.sede.sedeId}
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

export const Route = createFileRoute('/equipo/dispositivos')({
  component: RutaDispositivos,
});
