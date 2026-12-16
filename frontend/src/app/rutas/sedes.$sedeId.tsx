import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { PaginaSede } from '@/funcionalidades/sedes';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { destinoSeguro } from '../navegacion/volver';

function RutaSede() {
  const { sedeId } = Route.useParams();
  const navegar = useNavigate();
  return (
    <PantallaTrabajo volver={destinoSeguro(`/sedes/${sedeId}`)} ancho="angosta">
      {() => (
        <PaginaSede
          key={sedeId}
          sedeId={sedeId}
          alCambiarEstado={(mensaje) =>
            void navegar({ to: '/sedes', state: { sedeHecha: mensaje } })
          }
          enlaceSedes={
            <Link to="/sedes" className={`${clasesEnlaceTexto} gap-2`}>
              <Icono nombre="flecha" className="rotate-180" />
              Tus sedes
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/sedes/$sedeId')({
  component: RutaSede,
});
