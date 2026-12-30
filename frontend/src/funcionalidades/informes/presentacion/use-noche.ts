import { useEffect, useState } from 'react';

import { nocheEnElHotel } from '@/funcionalidades/reservas';

/** La noche que está corriendo; si la app quedó abierta desde ayer, se corrige al volver a ella. */
export function useNoche() {
  const [noche, setNoche] = useState(() => nocheEnElHotel());
  useEffect(() => {
    const alVolver = () => {
      setNoche(nocheEnElHotel());
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);
  return noche;
}
