import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { PaginaReservas, type VistaReservas } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { useBuscada } from '../buscador/use-buscada';
import { EnlaceApartar, EnlaceGrupo, EnlaceNuevoGrupo } from '../componentes/enlaces-grupo';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { EnlaceACalendario } from '../componentes/enlace-a-calendario';
import { clasesEnlaceBoton } from '../componentes/enlace-boton';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

function RutaReservas() {
  const navegar = useNavigate();
  const { ver = 'ultimas' } = Route.useSearch();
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
          vista={ver}
          alCambiarVista={(vista) =>
            void navegar({
              to: '/reservas',
              search: vista === 'grupos' ? { ver: vista } : {},
              replace: true,
              resetScroll: false,
            })
          }
          enlaceGrupo={(grupo) => <EnlaceGrupo grupo={grupo} />}
          enlaceNuevoGrupo={(texto) => <EnlaceNuevoGrupo texto={texto} />}
          enlaceApartar={<EnlaceApartar />}
          enlaceNueva={(texto) => (
            <Link to="/reservas/nueva" className={clasesEnlaceBoton}>
              {texto}
            </Link>
          )}
          enlaceCuenta={(reserva) =>
            sede.permisos.includes('folios.gestionar') ? <EnlaceCuenta reserva={reserva} /> : null
          }
          enlaceCalendario={(...cual) => <EnlaceACalendario {...{ cual }} sedeId={sede.sedeId} />}
          alRetomar={() => void navegar({ to: '/reservas/nueva' })}
        />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/')({
  validateSearch: ({ ver }: Record<string, unknown>): { ver?: VistaReservas } =>
    ver === 'grupos' ? { ver } : {},
  component: RutaReservas,
});
