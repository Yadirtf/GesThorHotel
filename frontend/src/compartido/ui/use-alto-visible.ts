import { type RefObject, useEffect } from 'react';

/**
 * Deja en `--alto-visible` lo que se ve de la pantalla. El teclado del celular no encoge la página: sin esto taparía
 * el final de lo que se muestra.
 */
export function useAltoVisible(referencia: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    // jsdom y navegadores muy viejos no lo tienen.
    const ventana = globalThis.visualViewport as VisualViewport | null | undefined;
    const elemento = referencia.current;
    if (!ventana || !elemento) return;
    const medir = () => {
      // Con la página ampliada a dos dedos se ve menos, pero no es el teclado.
      if (ventana.scale > 1) return;
      elemento.style.setProperty('--alto-visible', `${String(Math.round(ventana.height))}px`);
    };
    medir();
    ventana.addEventListener('resize', medir);
    return () => {
      ventana.removeEventListener('resize', medir);
    };
  }, [referencia]);
}
