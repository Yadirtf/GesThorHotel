import { useEffect, useState } from 'react';

/** El último valor que lleva un momento quieto: no se pregunta por cada tecla. */
export function useAsentado<T>(valor: T, clave: string, esperaMs: number): T | null {
  const [asentado, setAsentado] = useState({ clave, valor });
  useEffect(() => {
    const espera = window.setTimeout(() => {
      setAsentado({ clave, valor });
    }, esperaMs);
    return () => {
      window.clearTimeout(espera);
    };
    // La clave dice si el valor cambió: el objeto es nuevo en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, esperaMs]);
  return asentado.clave === clave ? asentado.valor : null;
}
