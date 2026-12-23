import { useCallback } from 'react';

import { type Paso, useContarPaso } from '@/funcionalidades/conversion';
import { useSesion } from '@/funcionalidades/sesion';

/** Cuenta los pasos de quien arma su plan sin haber entrado (#83): un hotel que ya tiene cuenta no es una venta. */
export function useContarVisita(): (paso: Paso) => void {
  const contar = useContarPaso();
  const anonima = useSesion().sesion.estado === 'anonima';
  return useCallback(
    (paso) => {
      if (anonima) contar(paso);
    },
    [anonima, contar],
  );
}
