import { useBlocker } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { usePendientes } from './pendientes';

const HOJA = 'hoja-prestada';

/**
 * Mientras el equipo está en manos del huésped, «Atrás» no hace nada: ni sale ni pregunta. A entrar sí se llega, porque
 * solo pasa con la sesión ya cerrada. Al recargar pregunta el navegador, y el cierre por falta de uso avisa que hay algo
 * sin guardar.
 */
export function useBloquearAtras(): (bloquear: boolean) => void {
  const [bloqueado, setBloqueado] = useState(false);
  const { fijar } = usePendientes();
  useEffect(() => {
    if (!bloqueado) return;
    fijar(HOJA, 'El huésped está con su hoja de llegada. ¿Salir sin guardarla?');
    return () => {
      fijar(HOJA, null);
    };
  }, [bloqueado, fijar]);
  useBlocker({
    shouldBlockFn: ({ next }) => next.pathname !== '/entrar',
    disabled: !bloqueado,
    enableBeforeUnload: bloqueado,
  });
  return setBloqueado;
}
