import { createFileRoute, Link } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';

import { PaginaNuevaSede } from '@/funcionalidades/sedes';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaNuevaSede() {
  return (
    <PantallaTrabajo volver="/sedes/nueva" ancho="angosta">
      {() => (
        <PaginaNuevaSede
          enlaceVolver={
            <Link to="/sedes" className={`${clasesEnlaceTexto} gap-2`}>
              <Icono nombre="flecha" className="rotate-180" />
              Tus sedes
            </Link>
          }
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
