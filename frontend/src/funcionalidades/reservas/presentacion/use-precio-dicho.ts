import type { Dinero } from '@gesthor/dominio';
import { useState } from 'react';

import type { Borrador, ConPlan } from '../dominio/borrador';
import type { TipoOfrecible } from '../dominio/cotizacion';

export interface CambioDePrecio {
  readonly antes: Dinero;
  readonly ahora: Dinero;
}

/**
 * El primer total que se vio para lo elegido (`clave`): el que se le dijo a quien llama. La consulta se repite sola y
 * puede traer otro; no se reserva con él hasta que se lo digan (ADR-0017 punto 3).
 */
export function useTotalDicho(
  clave: string,
  total: Dinero | null,
): { readonly cambio: CambioDePrecio | null; readonly yaSeDijo: () => void } {
  const [dicho, setDicho] = useState<{ clave: string; total: Dinero } | null>(null);
  const actual = total && { clave, total };
  if (actual && dicho?.clave !== clave) setDicho(actual);
  const cambio =
    actual && dicho?.clave === clave && !dicho.total.esIgualA(total)
      ? { antes: dicho.total, ahora: total }
      : null;
  return {
    cambio,
    yaSeDijo: () => {
      setDicho(actual);
    },
  };
}

/** El que alguien eligió. Si se puso solo el de convenio y deja de ofrecerse, el total cambia sin que nadie lo tocara. */
export const claveDelPlan = ({ plan, planElegido }: ConPlan, companiaId: string | null): string =>
  planElegido ? (plan?.planId ?? 'normal') : `solo/${companiaId ?? ''}`;

/** El de una sola habitación: cambia con las fechas, las personas, el tipo y el plan. */
export const usePrecioDicho = (
  { entrada, salida, personas, compania, ...plan }: Borrador,
  elegido: TipoOfrecible | null,
) =>
  useTotalDicho(
    `${entrada}/${salida}/${personas}/${elegido?.tipoId ?? ''}/${claveDelPlan(plan, compania?.companiaId ?? null)}`,
    elegido?.total ?? null,
  );
