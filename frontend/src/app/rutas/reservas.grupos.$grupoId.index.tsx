import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaGrupo } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { EnlaceACalendario } from '../componentes/enlace-a-calendario';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
import { EnlaceApartar, EnlaceConfirmar, VolverAGrupos } from '../componentes/enlaces-grupo';
import { PantallaReservas } from '../navegacion/pantalla-reservas';

function RutaGrupo() {
  const { grupoId } = Route.useParams();
  const { sesion } = useSesion();
  const conPin = sesion.estado === 'activa' && sesion.perfil.conPin;
  return (
    <PantallaReservas volver={`/reservas/grupos/${grupoId}`} ancho="angosta">
      {({ sede }) => (
        <PaginaGrupo
          key={`${sede.sedeId}${grupoId}`}
          sede={sede}
          grupoId={grupoId}
          conPin={conPin}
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
          enlaceCuenta={(reserva) =>
            sede.permisos.includes('folios.gestionar') ? (
              <EnlaceCuenta reserva={reserva} deGrupo={grupoId} />
            ) : null
          }
          enlaceCalendario={(...cual) => <EnlaceACalendario cual={cual} sedeId={sede.sedeId} />}
        />
      )}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/grupos/$grupoId/')({
  component: RutaGrupo,
});
