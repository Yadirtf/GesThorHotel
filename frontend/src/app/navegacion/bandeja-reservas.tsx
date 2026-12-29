import { Link } from '@tanstack/react-router';
import { Fragment, useCallback, useEffect } from 'react';

import { useAcceso } from '@/funcionalidades/acceso';
import { EnviosDeReservas, useDuda } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { usePendientes } from './pendientes';

const PREGUNTA = 'Hay una reserva sin confirmar. Si sales ahora, puede que no quede. ¿Salir?';

const CHECK_IN =
  'Hay un check-in sin confirmar. Búscalo en Llegadas antes de repetirlo. ¿Salir de todas formas?';

/** Un check-in sin confirmar (#103) se olvida al cerrar la sesión o la pestaña: antes, se pregunta. */
function CheckInSinConfirmar({ sedeId }: { readonly sedeId: string }) {
  const { fijar } = usePendientes();
  const [duda] = useDuda(sedeId);
  const hay = duda !== null;
  useEffect(() => {
    if (!hay) return;
    const alCerrar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
    };
    fijar('recibir', CHECK_IN);
    window.addEventListener('beforeunload', alCerrar);
    return () => {
      fijar('recibir', null);
      window.removeEventListener('beforeunload', alCerrar);
    };
  }, [fijar, hay]);
  return null;
}

/** Las reservas que la API aún no confirma siguen su curso en cualquier pantalla, y avisan si algo falló (#80). */
export function BandejaReservas({ ruta }: { readonly ruta: string }) {
  const { sesion } = useSesion();
  const acceso = useAcceso();
  const { fijar } = usePendientes();
  const alPendiente = useCallback(
    (pendiente: boolean) => {
      fijar('reservas', pendiente ? PREGUNTA : null);
    },
    [fijar],
  );
  if (sesion.estado !== 'activa' || acceso.estado !== 'listo' || !acceso.sede) return null;
  if (!acceso.sede.permisos.includes('reservas.gestionar')) return null;
  return (
    <Fragment key={acceso.sede.sedeId}>
      <CheckInSinConfirmar sedeId={acceso.sede.sedeId} />
      <EnviosDeReservas
        sedeId={acceso.sede.sedeId}
        // Ahí mismo se ve cada una.
        conAviso={ruta !== '/reservas'}
        alPendiente={alPendiente}
        enlaceReservas={
          <Link to="/reservas" className={clasesEnlaceTexto}>
            Ver reservas
          </Link>
        }
      />
    </Fragment>
  );
}
