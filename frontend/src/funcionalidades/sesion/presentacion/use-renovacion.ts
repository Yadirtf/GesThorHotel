import { useEffect, useMemo } from 'react';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import { crearRenovador } from './renovador';

/**
 * Mantiene un renovador vivo mientras la app está montada y lo conecta con la visibilidad de la pestaña.
 * `alTerminar` debe ser estable (por ejemplo, un useCallback sin dependencias).
 */
export function useRenovacion(casos: CasosSesion, alTerminar: () => void) {
  const renovador = useMemo(() => crearRenovador(casos, alTerminar), [casos, alTerminar]);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') renovador.revisarAlVolver();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
      renovador.programar(null);
    };
  }, [renovador]);

  return renovador.programar;
}
