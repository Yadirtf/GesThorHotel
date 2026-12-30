import { useEffect, useRef } from 'react';

/** Hace algo un momento después, una sola vez: programar de nuevo reemplaza lo que estaba por hacerse. */
export function useEspera() {
  const reloj = useRef<number>(undefined);
  const pendiente = useRef<(() => void) | null>(null);
  const cancelar = () => {
    window.clearTimeout(reloj.current);
    pendiente.current = null;
  };
  const yaMismo = () => {
    const hacer = pendiente.current;
    cancelar();
    hacer?.();
  };
  const programar = (hacer: () => void, ms: number) => {
    cancelar();
    pendiente.current = hacer;
    reloj.current = window.setTimeout(yaMismo, ms);
  };
  useEffect(
    () => () => {
      window.clearTimeout(reloj.current);
    },
    [],
  );
  return { programar, cancelar, yaMismo };
}
