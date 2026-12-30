import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';
import { useState } from 'react';

import type { AccesoListo } from '@/funcionalidades/acceso';
import { PaginaCambiarHabitacion } from '@/funcionalidades/reservas';

import { EnlaceACalendario } from '../componentes/enlace-a-calendario';
import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
import { marcarLimpia } from '../componentes/marcar-limpia';
import { PantallaReservas } from '../navegacion/pantalla-reservas';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** La habitación sobre la que se soltó en el calendario. Va en el historial, nunca en la URL. */
    pasarA?: string;
  }
}

const PREGUNTA = 'No sabemos si quedó el cambio de habitación. ¿Salir sin saberlo?';

const ENLACE_SALIDAS = (
  <Link to="/llegadas" search={{ ver: 'salen' }} className={clasesEnlaceSecundario}>
    Ver quién sale hoy
  </Link>
);
const ENLACE_CALENDARIO = (
  <Link to="/calendario" className={clasesEnlaceSecundario}>
    Ver el calendario
  </Link>
);

function CambiarEnSede({ sede }: Pick<AccesoListo, 'sede'>) {
  const { reservaId } = Route.useParams();
  const alPendiente = useSalidaConAviso(PREGUNTA);
  const [{ pasarA, ...llegoCon }] = useState(useRouterState({ select: (s) => s.location.state }));
  const { delCalendario, deLlegadas, deGrupo, deCierre, deReservas } = llegoCon;
  return (
    <PaginaCambiarHabitacion
      sede={sede}
      reservaId={reservaId}
      propuesta={typeof pasarA === 'string' ? pasarA : null}
      marcarLimpia={sede.permisos.includes('estados.limpiar') ? marcarLimpia : null}
      alPendiente={alPendiente}
      enlaceVolver={<EnlaceVolverReservas />}
      enlaceCheckIn={(paso) => (
        <Link
          to="/reservas/$reservaId/check-in"
          params={{ reservaId }}
          state={{
            ...(delCalendario && { delCalendario }),
            ...(deLlegadas && { deLlegadas }),
            ...(deGrupo && { deGrupo }),
            ...(deCierre && { deCierre }),
            ...(deReservas && { deReservas }),
          }}
          className={clasesEnlaceSecundario}
        >
          {paso === 'hacer' ? 'Hacer check\u2011in' : 'Ver check\u2011in'}
        </Link>
      )}
      enlaceCuenta={
        sede.permisos.includes('folios.gestionar') ? (
          <Link
            to="/reservas/$reservaId/cuenta"
            params={{ reservaId }}
            className={clasesEnlaceSecundario}
          >
            Ver la cuenta
          </Link>
        ) : null
      }
      {...{ enlaceSalidas: ENLACE_SALIDAS, enlaceCalendario: ENLACE_CALENDARIO }}
      enlaceLimpieza={
        sede.permisos.includes('estados.gestionar') ? (
          <Link to="/limpieza" className={clasesEnlaceSecundario}>
            Ir a Limpieza
          </Link>
        ) : null
      }
      enlaceAlargar={({ entrada, numero }) => (
        <EnlaceACalendario sedeId={sede.sedeId} cual={[entrada, numero, 'Alargar la estadía']} />
      )}
    />
  );
}

function RutaCambiarHabitacion() {
  const { reservaId } = Route.useParams();
  return (
    <PantallaReservas volver={`/reservas/${reservaId}/habitacion`} ancho="angosta" escribe>
      {({ sede }) => <CambiarEnSede key={`${sede.sedeId}${reservaId}`} sede={sede} />}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/$reservaId/habitacion')({
  component: RutaCambiarHabitacion,
});
