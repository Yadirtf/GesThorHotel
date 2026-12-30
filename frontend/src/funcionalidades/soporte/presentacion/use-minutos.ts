import { useEffect, useState } from 'react';

import { minutosQueQuedan } from '../dominio/visita';

/** Los minutos que quedan. Un celular dormido no cuenta: se vuelve a mirar el reloj al despertar. */
export function useMinutos(hasta: number): number {
  const [minutos, setMinutos] = useState(() => minutosQueQuedan(hasta, Date.now()));
  useEffect(() => {
    const mirar = () => {
      setMinutos(minutosQueQuedan(hasta, Date.now()));
    };
    mirar();
    const cada = setInterval(mirar, 1000);
    document.addEventListener('visibilitychange', mirar);
    return () => {
      clearInterval(cada);
      document.removeEventListener('visibilitychange', mirar);
    };
  }, [hasta]);
  return minutos;
}
