import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';

/**
 * Al cambiar de pantalla, el foco pasa al contenido: con teclado o lector de pantalla no hay que recorrer el menú
 * otra vez, ni se pierde al inicio de la página. Si la pantalla nueva ya lo puso en un campo suyo, se respeta.
 */
export function useFocoAlNavegar(): void {
  const mostrada = useRouterState({ select: (s) => s.resolvedLocation?.pathname });
  const anterior = useRef<string | undefined>(undefined);
  useEffect(() => {
    const primera = anterior.current === undefined;
    const misma = anterior.current === mostrada;
    anterior.current = mostrada;
    if (primera || misma) return;
    const contenido = document.getElementById('contenido');
    if (contenido && !contenido.contains(document.activeElement)) contenido.focus();
  }, [mostrada]);
}
