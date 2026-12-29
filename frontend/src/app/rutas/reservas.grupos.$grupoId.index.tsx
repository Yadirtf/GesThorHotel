import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';

import { hoyEnElHotel, PaginaGrupo, tocaSalir } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { ConAnticipos } from '../componentes/con-anticipos';
import { EnlaceACalendario } from '../componentes/enlace-a-calendario';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceCheckIn } from '../componentes/enlace-check-in';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
import { EnlaceApartar, EnlaceConfirmar, VolverAGrupos } from '../componentes/enlaces-grupo';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

function RutaGrupo() {
  const { grupoId } = Route.useParams();
  const { sesion } = useSesion();
  const conPin = sesion.estado === 'activa' && sesion.perfil.conPin;
  const deReservas = useRouterState({ select: (s) => s.location.state.deReservas });
  return (
    <PantallaReservas volver={`/reservas/grupos/${grupoId}`} ancho="angosta">
      {({ sede }) => (
        <ConAnticipos key={sede.sedeId} sede={sede}>
          {({ registrar, faltaAlGrupo }) => (
            <PaginaGrupo
              key={`${sede.sedeId}${grupoId}`}
              sede={sede}
              grupoId={grupoId}
              conPin={conPin}
              sinAnticipo={faltaAlGrupo(grupoId)}
              // Con PIN no hay lista de grupos.
              enlaceVolver={conPin ? <EnlaceVolverReservas /> : <VolverAGrupos />}
              enlaceApartar={conPin ? null : <EnlaceApartar grupoId={grupoId} />}
              enlaceConfirmar={({ bloqueoId }, nombre) => (
                <EnlaceConfirmar {...{ grupoId, bloqueoId, nombre }} />
              )}
              enlaceAgregar={(principal) =>
                conPin ? null : (
                  <Link
                    to="/reservas/grupos/$grupoId/agregar"
                    params={{ grupoId }}
                    className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
                  >
                    Agregar habitaciones
                  </Link>
                )
              }
              enlaceCheckIn={(reserva, paso) => (
                <EnlaceCheckIn {...{ reserva, paso }} deReservas={deReservas} deGrupo={grupoId} />
              )}
              enlaceCuenta={(reserva) =>
                sede.permisos.includes('folios.gestionar') ? (
                  <EnlaceCuenta
                    reserva={reserva}
                    registrar={registrar(reserva.reservaId)}
                    alCheckOut={tocaSalir(reserva, hoyEnElHotel())}
                    deReservas={deReservas}
                    deGrupo={grupoId}
                  />
                ) : null
              }
              enlaceCalendario={(...cual) => <EnlaceACalendario cual={cual} sedeId={sede.sedeId} />}
            />
          )}
        </ConAnticipos>
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/grupos/$grupoId/')({
  component: RutaGrupo,
});
