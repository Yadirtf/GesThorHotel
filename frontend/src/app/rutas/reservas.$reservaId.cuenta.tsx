import { createFileRoute, Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useCallback, useState } from 'react';

import { PaginaCuenta } from '@/funcionalidades/folios';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceCheckIn } from '../componentes/enlace-check-in';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

/** Se llegó a registrar un pago. Al abrirse el diálogo se olvida: recargar o volver atrás no lo abre otra vez. */
function useAPagar() {
  const navegar = useNavigate();
  const aPagar = useRouterState({ select: (s) => s.location.state.aPagar === true });
  const alAbrirPago = useCallback(
    () =>
      void navegar({
        to: '.',
        state: (antes) => ({ ...antes, aPagar: undefined }),
        replace: true,
        resetScroll: false,
      }),
    [navegar],
  );
  return aPagar ? alAbrirPago : null;
}

/** Lo que traía al entrar: del check-in se vuelve a donde se estaba antes. */
function useDeDonde() {
  const { delCalendario, deLlegadas, deGrupo, deCierre, deReservas } = useRouterState({
    select: (s) => s.location.state,
  });
  return {
    ...(delCalendario && { delCalendario }),
    ...(deLlegadas && { deLlegadas }),
    ...(deGrupo && { deGrupo }),
    ...(deCierre && { deCierre }),
    deReservas,
  };
}

function RutaCuenta() {
  const alAbrirPago = useAPagar();
  const { reservaId } = Route.useParams();
  const { sesion } = useSesion();
  const deDonde = useDeDonde();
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
          alAbrirPago={alAbrirPago}
          alPedirContrasena={
            sesion.estado === 'activa' && sesion.perfil.conPin
              ? () => {
                  setParaCobrar(true);
                }
              : null
          }
          enlaceVolver={<EnlaceVolverReservas />}
          enlaceCheckIn={(reserva, paso) => (
            <EnlaceCheckIn principal {...deDonde} {...{ reserva, paso }} />
          )}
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
