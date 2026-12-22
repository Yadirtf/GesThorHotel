import { useBlocker } from '@tanstack/react-router';
import { useState } from 'react';

const AVISO_SALIR = 'Tienes cambios sin guardar. ¿Salir sin guardarlos?';

/** Pregunta antes de perder lo escrito. Devuelve cómo avisar si hay cambios; al guardar se sale con `ignoreBlocker`. */
export function useSalidaConAviso(): (pendiente: boolean) => void {
  const [pendiente, setPendiente] = useState(false);
  useBlocker({
    shouldBlockFn: () => !window.confirm(AVISO_SALIR),
    disabled: !pendiente,
    enableBeforeUnload: pendiente,
  });
  return setPendiente;
}
