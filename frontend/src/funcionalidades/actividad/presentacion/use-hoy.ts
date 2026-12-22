import { useEffect, useState } from 'react';

import { hoyEnColombia } from '../dominio/por-dia';

/** El día de hoy en Colombia; si la app quedó abierta desde ayer, se corrige al volver a ella. */
export function useHoy() {
  const [hoy, setHoy] = useState(() => hoyEnColombia());
  useEffect(() => {
    const alVolver = () => {
      setHoy(hoyEnColombia());
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);
  return hoy;
}
