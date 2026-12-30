import { createFileRoute, useRouterState } from '@tanstack/react-router';
import { useState } from 'react';

import type { AccesoListo } from '@/funcionalidades/acceso';
import { hoyEnElHotel, PaginaCheckIn, tocaSalir } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceCambiarHabitacion } from '../componentes/enlace-cambiar-habitacion';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { EnlaceVolverReservas } from '../componentes/enlace-volver-reservas';
import { marcarLimpia } from '../componentes/marcar-limpia';
import { enlaceContacto } from '../navegacion/pantalla-huespedes';
import { PantallaReservas } from '../navegacion/pantalla-reservas';
import { useBloquearAtras } from '../navegacion/use-bloquear-atras';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Se acaba de recibir sin reserva (#103): lo que sigue es cobrarle. */
    recienRecibido?: boolean;
  }
}

function CheckInDeSede({ acceso }: { readonly acceso: AccesoListo }) {
  const { reservaId } = Route.useParams();
  const { sesion } = useSesion();
  const alPendiente = useSalidaConAviso();
  const bloquearAtras = useBloquearAtras();
  // Lo que traía al entrar: de la cuenta se vuelve a donde se estaba antes de venir aquí.
  const [{ delCalendario, deLlegadas, deGrupo, deCierre, deReservas, recienRecibido = false }] =
    useState(useRouterState({ select: (s) => s.location.state }));
  const { sede } = acceso;
  const conPin = sesion.estado === 'activa' && sesion.perfil.conPin;
  return (
    <PaginaCheckIn
      sede={sede}
      reservaId={reservaId}
      conPin={conPin}
      recienRecibido={recienRecibido}
      enlaceVolver={<EnlaceVolverReservas />}
      enlaceCuenta={(reserva) =>
        sede.permisos.includes('folios.gestionar') ? (
          <EnlaceCuenta
            principal
            registrar={recienRecibido && !conPin && !reserva.cierre ? 'pago' : null}
            reserva={reserva}
            alCheckOut={tocaSalir(reserva, hoyEnElHotel())}
            {...(delCalendario && { delCalendario })}
            {...(deLlegadas && { deLlegadas })}
            {...(deGrupo && { deGrupo })}
            {...(deCierre && { deCierre })}
            deReservas={deReservas}
          />
        ) : null
      }
      enlaceHabitacion={
        <EnlaceCambiarHabitacion
          reservaId={reservaId}
          {...(delCalendario && { delCalendario })}
          {...(deLlegadas && { deLlegadas })}
          {...(deGrupo && { deGrupo })}
          {...(deCierre && { deCierre })}
          deReservas={deReservas}
        />
      }
      marcarLimpia={sede.permisos.includes('estados.limpiar') ? marcarLimpia : null}
      enlaceContacto={enlaceContacto(acceso)}
      claseEnlace={clasesEnlaceSecundario}
      alPendiente={alPendiente}
      bloquearAtras={bloquearAtras}
    />
  );
}

function RutaCheckIn() {
  const { reservaId } = Route.useParams();
  return (
    <PantallaReservas volver={`/reservas/${reservaId}/check-in`} ancho="angosta" escribe>
      {(acceso) => <CheckInDeSede key={`${acceso.sede.sedeId}${reservaId}`} acceso={acceso} />}
    </PantallaReservas>
  );
}

export const Route = createFileRoute('/reservas/$reservaId/check-in')({
  component: RutaCheckIn,
});
