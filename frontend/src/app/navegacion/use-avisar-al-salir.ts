import { useBlocker } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { usePendientes } from './pendientes';

/**
 * Lo que se conserva al cambiar de pantalla, pero no al recargar ni al salir de la sesión: solo se pregunta en esos dos
 * casos. Devuelve cómo avisar si hay algo.
 */
export function useAvisarAlSalir(de: string, pregunta: string): (pendiente: boolean) => void {
  const [pendiente, setPendiente] = useState(false);
  const { fijar } = usePendientes();
  useEffect(() => {
    fijar(de, pendiente ? pregunta : null);
    return () => {
      fijar(de, null);
    };
  }, [fijar, de, pendiente, pregunta]);
  useBlocker({ shouldBlockFn: () => false, disabled: !pendiente, enableBeforeUnload: pendiente });
  return setPendiente;
}
