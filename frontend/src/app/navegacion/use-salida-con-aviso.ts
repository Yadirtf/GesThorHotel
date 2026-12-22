import { useBlocker } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { usePendientes } from './pendientes';

const AVISO_SALIR = 'Tienes cambios sin guardar. ¿Salir sin guardarlos?';
const PANTALLA = 'pantalla';

/** Pregunta antes de perder lo escrito. Devuelve cómo avisar si hay cambios; al guardar se sale con `ignoreBlocker`. */
export function useSalidaConAviso(pregunta = AVISO_SALIR): (pendiente: boolean) => void {
  const [pendiente, setPendiente] = useState(false);
  const { fijar } = usePendientes();
  useEffect(() => {
    fijar(PANTALLA, pendiente ? pregunta : null);
    return () => {
      fijar(PANTALLA, null);
    };
  }, [fijar, pendiente, pregunta]);
  useBlocker({
    // A entrar solo se llega con la sesión ya cerrada: quedarse dejaría una pantalla que no puede guardar nada.
    shouldBlockFn: ({ next }) => next.pathname !== '/entrar' && !window.confirm(pregunta),
    disabled: !pendiente,
    enableBeforeUnload: pendiente,
  });
  return setPendiente;
}
