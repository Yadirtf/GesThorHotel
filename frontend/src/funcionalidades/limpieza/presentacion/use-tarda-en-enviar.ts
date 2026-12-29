import { useEffect, useState } from 'react';

/** Con buena señal sale en un instante: decir «Por enviar» sería un parpadeo. */
const ESPERA_MS = 2_000;

/** true si lleva un rato sin poder enviarse. */
export function useTardaEnEnviar(pendiente: boolean): boolean {
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    if (!pendiente) return;
    const reloj = window.setTimeout(() => {
      setTarda(true);
    }, ESPERA_MS);
    return () => {
      window.clearTimeout(reloj);
      setTarda(false);
    };
  }, [pendiente]);
  return tarda;
}
