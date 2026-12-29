import { useCallback } from 'react';

import { type EstadoAcceso, useAcceso } from '@/funcionalidades/acceso';
import { EnvioDeMarcas, useConservarLista } from '@/funcionalidades/limpieza';
import { useSesion } from '@/funcionalidades/sesion';

import { usePendientes } from './pendientes';
import { useEquipoCompartido } from './use-equipo-compartido';

const pregunta = (cuantas: number): string =>
  cuantas === 1
    ? 'Tienes 1 habitación por enviar. Queda guardada en este celular y se envía cuando vuelvas a entrar hoy. ¿Salir?'
    : `Tienes ${cuantas} habitaciones por enviar. Quedan guardadas en este celular y se envían cuando vuelvas a entrar hoy. ¿Salir?`;

function quienLimpia({ sede, acceso: { miembroId } }: Extract<EstadoAcceso, { estado: 'listo' }>) {
  return sede?.permisos.includes('limpieza.propias') && miembroId
    ? { sedeId: sede.sedeId, miembroId }
    : null;
}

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
  const quien =
    sesion.estado === 'activa' && acceso.estado === 'listo' ? quienLimpia(acceso) : null;
  const compartido = useEquipoCompartido();
  const nadie = sesion.estado === 'anonima' && sesion.sinComprobar === undefined;
  // Quien acaba de entrar puede ser otra persona: no se espera a saber a qué sedes entra.
  const seSabe =
    nadie || (sesion.estado === 'activa' && (sesion.entro || acceso.estado === 'listo'));
  useConservarLista(seSabe ? (compartido ? null : quien) : undefined);
  return quien ? <EnvioDeMarcas {...quien} alPendiente={alPendiente} /> : null;
}
