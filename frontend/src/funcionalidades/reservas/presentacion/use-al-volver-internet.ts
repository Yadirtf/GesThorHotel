import { useEffect } from 'react';

/** Lo que quedó sin respuesta se vuelve a preguntar solo. */
export function useAlVolverInternet(activo: boolean, reintentar: () => void) {
  useEffect(() => {
    if (!activo) return;
    window.addEventListener('online', reintentar);
    return () => {
      window.removeEventListener('online', reintentar);
    };
  }, [activo, reintentar]);
}
