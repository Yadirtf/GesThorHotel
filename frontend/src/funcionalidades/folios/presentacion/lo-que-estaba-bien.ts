import type { Dinero } from '@gesthor/dominio';

import { cifrasDeDinero } from '@/compartido/ui/dinero-escrito';

import type { Movimiento } from '../dominio/folio';

/**
 * De lo que se anuló y se vuelve a anotar se conserva lo que estaba bien. El valor correcto no se sabe: proponer todo lo que falta
 * sería otro error.
 */
export function loQueEstabaBien(deAntes: Movimiento | null, tope: Dinero) {
  if (!deAntes) return { cifras: null, medio: null };
  if (deAntes.anulado?.motivo !== 'medio-equivocado') return { cifras: '', medio: deAntes.medio };
  const { monto } = deAntes;
  return { cifras: cifrasDeDinero(monto.esMayorQue(tope) ? tope : monto), medio: null };
}
