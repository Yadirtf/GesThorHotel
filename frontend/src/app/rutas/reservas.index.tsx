import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaReservas } from '@/funcionalidades/reservas';

import { clasesEnlaceBoton } from '../componentes/enlace-boton';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

function RutaReservas() {
  const navegar = useNavigate();
  return (
    <PantallaReservas volver="/reservas" ancho="angosta">
      {({ sede }) => (
        <PaginaReservas
          key={sede.sedeId}
          sede={sede}
          enlaceNueva={(texto) => (
            <Link to="/reservas/nueva" className={clasesEnlaceBoton}>
              {texto}
            </Link>
          )}
          alRetomar={() => void navegar({ to: '/reservas/nueva' })}
        />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/')({
  component: RutaReservas,
});
