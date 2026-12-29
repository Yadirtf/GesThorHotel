import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import {
  leerVista,
  PaginaCalendario,
  type PropiedadesPaginaCalendario,
  type VistaCalendario,
} from '@/funcionalidades/calendario';
import {
  hoyEnElHotel,
  type HuecoElegido,
  useRecibirEn,
  useReservarHabitacion,
} from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { useBuscada } from '../buscador/use-buscada';
import { clasesEnlaceBoton, clasesEnlaceSecundario } from '../componentes/enlace-boton';
import { EnlaceCambiarHabitacion } from '../componentes/enlace-cambiar-habitacion';
import { EnlaceCheckIn } from '../componentes/enlace-check-in';
import { EnlaceCuenta } from '../componentes/enlace-cuenta';
import { PantallaReservas } from '../navegacion/pantalla-reservas';
import { usePreferencias } from '../preferencias/proveedor-preferencias';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Los días que se miraban al tocar un hueco, para volver a ellos. */
    delCalendario?: VistaCalendario;
  }
}

const ENLACE_NUEVA = (
  <Link to="/reservas/nueva" className={clasesEnlaceSecundario}>
    Nueva reserva
  </Link>
);
const ENLACE_AGREGAR = (
  <Link to="/habitaciones/agregar" className={clasesEnlaceBoton}>
    Agregar habitaciones
  </Link>
);

const enlaceGrupo = ({ grupoId }: { readonly grupoId: string }) => (
  <Link to="/reservas/grupos/$grupoId" params={{ grupoId }} className={clasesEnlaceBoton}>
    Ver el grupo
  </Link>
);

/** Lo que se hace con la reserva que se tocó. */
const enlacesDe = (
  sede: AccesoListo['sede'],
  vista: VistaCalendario,
): Pick<
  PropiedadesPaginaCalendario,
  'enlaceReserva' | 'enlaceCuenta' | 'enlaceCheckIn' | 'enlaceHabitacion'
> => ({
  enlaceReserva: (numero, principal) => (
    <Link
      to="/reservas"
      state={{ buscada: { que: 'reserva', id: String(numero), sedeId: sede.sedeId } }}
      className={principal ? clasesEnlaceBoton : clasesEnlaceSecundario}
    >
      Ver la reserva
    </Link>
  ),
  enlaceCuenta: sede.permisos.includes('folios.gestionar')
    ? (estadia, principal) => (
        <EnlaceCuenta
          reserva={estadia}
          principal={principal}
          delCalendario={vista}
          alCheckOut={estadia.alojado && !estadia.yaSalio && estadia.salida <= hoyEnElHotel()}
        />
      )
    : null,
  enlaceCheckIn: (estadia, principal) => (
    <EnlaceCheckIn
      reserva={estadia}
      paso={estadia.alojado ? 'ver' : 'hacer'}
      principal={principal}
      delCalendario={vista}
    />
  ),
  enlaceHabitacion: ({ reservaId }) => (
    <EnlaceCambiarHabitacion reservaId={reservaId} delCalendario={vista} />
  ),
});

function CalendarioDeSede({ sede }: Pick<AccesoListo, 'sede'>) {
  const vista = Route.useSearch();
  const navegar = useNavigate();
  const { sesion } = useSesion();
  const { densidad } = usePreferencias();
  const elegida = useBuscada('reserva')(sede.sedeId);
  const reservar = useReservarHabitacion(sede.sedeId);
  const recibir = useRecibirEn(sede.sedeId);
  return (
    <PaginaCalendario
      sede={sede}
      vista={vista}
      conPin={sesion.estado === 'activa' && sesion.perfil.conPin}
      guiado={densidad === 'guiada'}
      alCambiar={(nueva) =>
        void navegar({ to: '/calendario', search: nueva, replace: true, resetScroll: false })
      }
      alReservar={(hueco: HuecoElegido) => {
        reservar(hueco);
        void navegar({ to: '/reservas/nueva', state: { delCalendario: vista } });
      }}
      alRecibir={(hueco) => {
        recibir(hueco);
        void navegar({ to: '/reservas/recibir', state: { delCalendario: vista } });
      }}
      porCambiar={elegida && { numero: Number(elegida.id), vez: elegida.vez }}
      {...enlacesDe(sede, vista)}
      alPasar={(reservaId, pasarA) =>
        void navegar({
          to: '/reservas/$reservaId/habitacion',
          params: { reservaId },
          state: { delCalendario: vista, pasarA },
        })
      }
      enlaceGrupo={enlaceGrupo}
      {...{ enlaceNueva: ENLACE_NUEVA, enlaceAgregar: ENLACE_AGREGAR }}
    />
  );
}

const RutaCalendario = () => (
  <PantallaReservas volver="/calendario" ancho="ancha">
    {({ sede }) => <CalendarioDeSede key={sede.sedeId} sede={sede} />}
  </PantallaReservas>
);

export const Route = createFileRoute('/calendario')({
  validateSearch: (busqueda: Record<string, unknown>): VistaCalendario => leerVista(busqueda),
  component: RutaCalendario,
});
