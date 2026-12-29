import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import {
  hoyEnElHotel,
  leerVistaReservas,
  PaginaReservas,
  tocaSalir,
  type VistaReservas,
} from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { useBuscada } from '../buscador/use-buscada';
import { ConAnticipos } from '../componentes/con-anticipos';
import { busquedaDeReservas } from '../componentes/enlace-volver-reservas';
import { EnlaceApartar, EnlaceGrupo, EnlaceNuevoGrupo } from '../componentes/enlaces-grupo';
import { EnlaceCheckIn } from '../componentes/enlace-check-in';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { EnlaceACalendario } from '../componentes/enlace-a-calendario';
import { clasesEnlaceBoton } from '../componentes/enlace-boton';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

function useBuscadaPorNumero() {
  const buscada = useBuscada('reserva');
  return (sedeId: string) => {
    const hallada = buscada(sedeId);
    return hallada && { numero: Number(hallada.id), vez: hallada.vez };
  };
}

function RutaReservas() {
  const navegar = useNavigate();
  const { ver = 'ultimas' } = Route.useSearch();
  const { sesion } = useSesion();
  const enSede = useBuscadaPorNumero();
  return (
    <PantallaReservas volver="/reservas" ancho="angosta">
      {({ sede }) => (
        <ConAnticipos key={sede.sedeId} sede={sede}>
          {({ registrar, marca, vista: sinAnticipo }) => (
            <PaginaReservas
              sede={sede}
              buscada={enSede(sede.sedeId)}
              conPin={sesion.estado === 'activa' && sesion.perfil.conPin}
              vista={ver}
              sinAnticipo={sinAnticipo}
              marca={({ reservaId }) => marca(reservaId)}
              enlaceAnticipo={(reserva) => {
                const que = registrar(reserva.reservaId);
                return que && <EnlaceCuenta reserva={reserva} deReservas={ver} registrar={que} />;
              }}
              alCambiarVista={(vista) =>
                void navegar({
                  to: '/reservas',
                  search: busquedaDeReservas(vista),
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
              enlaceCheckIn={(reserva, paso) => (
                <EnlaceCheckIn {...{ reserva, paso }} deReservas={ver} />
              )}
              enlaceCuenta={(reserva) =>
                sede.permisos.includes('folios.gestionar') ? (
                  <EnlaceCuenta
                    {...{ reserva, deReservas: ver }}
                    registrar={registrar(reserva.reservaId)}
                    alCheckOut={tocaSalir(reserva, hoyEnElHotel())}
                  />
                ) : null
              }
              enlaceCalendario={(...cual) => (
                <EnlaceACalendario {...{ cual }} sedeId={sede.sedeId} />
              )}
              alRetomar={() => void navegar({ to: '/reservas/nueva' })}
            />
          )}
        </ConAnticipos>
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/')({
  validateSearch: ({ ver }: Record<string, unknown>): { ver?: VistaReservas } =>
    busquedaDeReservas(leerVistaReservas(ver)),
  component: RutaReservas,
});
