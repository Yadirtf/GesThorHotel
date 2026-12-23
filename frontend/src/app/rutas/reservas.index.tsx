import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaReservas } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { useBuscada } from '../buscador/use-buscada';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

function RutaReservas() {
  const navegar = useNavigate();
  const { sesion } = useSesion();
  const buscada = useBuscada('reserva');
  const enSede = (sedeId: string) => {
    const hallada = buscada(sedeId);
    return hallada && { numero: Number(hallada.id), vez: hallada.vez };
  };
  return (
    <PantallaReservas volver="/reservas" ancho="angosta">
      {({ sede }) => (
        <PaginaReservas
          key={sede.sedeId}
          sede={sede}
          buscada={enSede(sede.sedeId)}
          conPin={sesion.estado === 'activa' && sesion.perfil.conPin}
          enlaceNueva={(texto) => (
            <Link to="/reservas/nueva" className={clasesEnlaceBoton}>
              {texto}
            </Link>
          )}
          enlaceCuenta={(reserva) =>
            sede.permisos.includes('folios.gestionar') ? <EnlaceCuenta reserva={reserva} /> : null
          }
          enlaceCalendario={(entrada, numero, texto) => (
            <Link
              to="/calendario"
              search={{ desde: entrada }}
              state={{ buscada: { que: 'reserva', id: String(numero), sedeId: sede.sedeId } }}
              className={clasesEnlaceSecundario}
              aria-label={`${texto}, reserva ${numero}`}
            >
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
