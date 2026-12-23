import { useEffect, useRef, useState } from 'react';

const SENALES = ['pointerdown', 'keydown', 'scroll'] as const;

/** true si nadie toca la pantalla en `ms`. Al primer toque, o al volver a la pestaña, sigue y llama a `alVolver`. */
export function usePausaSinUso(ms: number, alVolver: () => unknown): boolean {
  const [enPausa, setEnPausa] = useState(false);
  const pausada = useRef(false);
  useEffect(() => {
    const pausar = () => {
      pausada.current = true;
      setEnPausa(true);
    };
    let reloj = window.setTimeout(pausar, ms);
    const usar = () => {
      window.clearTimeout(reloj);
      reloj = window.setTimeout(pausar, ms);
      if (!pausada.current) return;
      pausada.current = false;
      setEnPausa(false);
      alVolver();
    };
    const alVerse = () => {
      if (document.visibilityState === 'visible') usar();
    };
    for (const senal of SENALES) window.addEventListener(senal, usar, { passive: true });
    document.addEventListener('visibilitychange', alVerse);
    return () => {
      window.clearTimeout(reloj);
      for (const senal of SENALES) window.removeEventListener(senal, usar);
      document.removeEventListener('visibilitychange', alVerse);
    };
  }, [ms, alVolver]);
  return enPausa;
}
