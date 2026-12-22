import { Link } from '@tanstack/react-router';
import { useCallback } from 'react';

import { useAcceso } from '@/funcionalidades/acceso';
import { EnviosDeReservas } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';
import { usePendientes } from './pendientes';

const PREGUNTA = 'Hay una reserva sin confirmar. Si sales ahora, puede que no quede. ¿Salir?';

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
    <EnviosDeReservas
      key={acceso.sede.sedeId}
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
  );
}
