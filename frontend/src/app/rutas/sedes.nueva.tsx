import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaNuevaSede } from '@/funcionalidades/sedes';

import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaNuevaSede() {
  return (
    <PantallaTrabajo volver="/sedes/nueva" ancho="angosta">
      {() => (
        <PaginaNuevaSede
          enlaceEquipo={
            <Link to="/equipo" className={clasesEnlaceBoton}>
              Ir a Tu equipo
            </Link>
          }
          enlaceSedes={
            <Link to="/sedes" className={clasesEnlaceSecundario}>
              Ver tus sedes
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/sedes/nueva')({
  component: RutaNuevaSede,
});
