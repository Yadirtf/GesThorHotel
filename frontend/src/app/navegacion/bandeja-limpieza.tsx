import { useCallback } from 'react';

import { useAcceso } from '@/funcionalidades/acceso';
import { EnvioDeMarcas } from '@/funcionalidades/limpieza';
import { useSesion } from '@/funcionalidades/sesion';

import { usePendientes } from './pendientes';

const pregunta = (cuantas: number): string =>
  cuantas === 1
    ? 'Tienes 1 habitación por enviar. Queda guardada en este celular y se envía cuando vuelvas a entrar hoy. ¿Salir?'
    : `Tienes ${cuantas} habitaciones por enviar. Quedan guardadas en este celular y se envían cuando vuelvas a entrar hoy. ¿Salir?`;

/** Lo que alguien limpió sin señal sigue saliendo en cualquier pantalla, solo con su sesión (#104). */
export function BandejaLimpieza() {
  const { sesion } = useSesion();
  const acceso = useAcceso();
  const { fijar } = usePendientes();
  const alPendiente = useCallback(
    (cuantas: number) => {
      fijar('limpieza', cuantas > 0 ? pregunta(cuantas) : null, true);
    },
    [fijar],
  );
  if (sesion.estado !== 'activa' || acceso.estado !== 'listo') return null;
  const { sede } = acceso;
  const { miembroId } = acceso.acceso;
  if (!sede?.permisos.includes('limpieza.propias') || !miembroId) return null;
  return <EnvioDeMarcas sedeId={sede.sedeId} miembroId={miembroId} alPendiente={alPendiente} />;
}
