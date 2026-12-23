import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';

import { PaginaCuenta } from '@/funcionalidades/folios';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

function RutaCuenta() {
  const { reservaId } = Route.useParams();
  const { sesion } = useSesion();
  const [paraCobrar, setParaCobrar] = useState(false);
  return (
    <PantallaReservas
      volver={`/reservas/${reservaId}/cuenta`}
      ancho="ancha"
      conContrasena={paraCobrar}
    >
      {({ sede }) => (
        <PaginaCuenta
          key={`${sede.sedeId}${reservaId}`}
          sede={sede}
          reservaId={reservaId}
          alPedirContrasena={
            sesion.estado === 'activa' && sesion.perfil.conPin
              ? () => {
                  setParaCobrar(true);
                }
              : null
          }
          enlaceVolver={<EnlaceVolverReservas />}
          enlaceReservas={
            <Link to="/reservas" className={clasesEnlaceSecundario}>
              Ir a Reservas
            </Link>
          }
        />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/$reservaId/cuenta')({
  component: RutaCuenta,
});
