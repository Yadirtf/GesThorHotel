import { useEffect, useState } from 'react';

import { useCopiar } from '@/compartido/ui/use-copiar';

import { textoCodigosRecuperacion } from '../dominio/codigo-verificacion';

/** Descarga los códigos en un .txt; no pasan por ningún servidor. */
function descargar(texto: string): void {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'gesthor-codigos-de-recuperacion.txt';
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  // Safari y Firefox cancelan la descarga si la URL se libera en el mismo instante del clic.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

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
      descargar(texto);
    },
  };
}
