import { useEffect, useState } from 'react';

import { descargarArchivo } from '@/compartido/ui/descargar-archivo';
import { useCopiar } from '@/compartido/ui/use-copiar';

import { textoCodigosRecuperacion } from '../dominio/codigo-verificacion';

/**
 * Estado de la pantalla de los códigos: copiar, descargar y la casilla de «ya los guardé». Mientras no estén
 * guardados, el navegador pregunta antes de recargar o salir: los códigos no se pueden volver a ver.
 */
export function useCodigosRecuperacion(codigos: readonly string[], cuenta: string) {
  const texto = textoCodigosRecuperacion(codigos, cuenta);
  const [copiado, copiar] = useCopiar(texto);
  const [guardados, setGuardados] = useState(false);
  useEffect(() => {
    if (guardados) return undefined;
    const avisar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
    };
    window.addEventListener('beforeunload', avisar);
    return () => {
      window.removeEventListener('beforeunload', avisar);
    };
  }, [guardados]);
  return {
    copiado,
    copiar,
    guardados,
    setGuardados,
    descargar: () => {
      descargarArchivo(
        new Blob([texto], { type: 'text/plain;charset=utf-8' }),
        'gesthor-codigos-de-recuperacion.txt',
      );
    },
  };
}
