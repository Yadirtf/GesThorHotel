import type { Dinero } from '@gesthor/dominio';
import { useState } from 'react';

import type { Borrador } from '../dominio/borrador';
import type { TipoOfrecible } from '../dominio/cotizacion';

export interface CambioDePrecio {
  readonly antes: Dinero;
  readonly ahora: Dinero;
}

/**
 * El primer total que se vio para estas fechas, personas, habitación y plan: el que se le dijo a quien llama. La consulta se
 * repite sola y puede traer otro; no se reserva con él hasta que se lo digan (ADR-0017 punto 3).
 */
export function usePrecioDicho(
  { entrada, salida, personas, plan }: Borrador,
  elegido: TipoOfrecible | null,
): { readonly cambio: CambioDePrecio | null; readonly yaSeDijo: () => void } {
  const [dicho, setDicho] = useState<{ clave: string; total: Dinero } | null>(null);
  const actual = elegido && {
    clave: `${entrada}/${salida}/${personas}/${elegido.tipoId}/${plan?.planId ?? ''}`,
    total: elegido.total,
  };
  if (actual && dicho?.clave !== actual.clave) setDicho(actual);
  const cambio =
    actual && dicho?.clave === actual.clave && !dicho.total.esIgualA(actual.total)
      ? { antes: dicho.total, ahora: actual.total }
      : null;
  return {
    cambio,
    yaSeDijo: () => {
      setDicho(actual);
    },
  };
}
