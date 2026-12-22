import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { ajustarACapacidad, personasCubiertas } from '../dominio/precio-por-personas';
import type { PrecioNoche, Tramo } from '../dominio/precio-por-personas';
import { textoPersonas } from '../dominio/precios-escritos';

/** «2 personas», «De 2 a 4 personas». */
export const textoTramo = ({ desde, hasta }: Pick<Tramo, 'desde' | 'hasta'>): string =>
  desde === hasta ? textoPersonas(desde) : `De ${desde} a ${textoPersonas(hasta)}`;

/** Para la lista de hoy: a cuántas cubre el precio grande y qué cambia. Nada si es fijo. */
export function resumenPersonas(guardada: PrecioNoche, capacidad: number): string | null {
  const noche = ajustarACapacidad(guardada, capacidad);
  if (!noche.porPersonas) return null;
  const { una, adicional } = noche.porPersonas;
  const hasta = personasCubiertas(noche, capacidad);
  return [
    una || hasta === 1
      ? textoTramo({ desde: una ? 2 : 1, hasta })
      : `Hasta ${textoPersonas(hasta)}`,
    ...(una ? [`Una sola:\u00a0${textoDinero(una)}`] : []),
    ...(adicional ? [`Adicional:\u00a0${textoDinero(adicional.precio)}`] : []),
  ].join(' · ');
}

/** « para 2 personas» tras un monto que cambia según las personas; vacío si es fijo. */
export function paraCuantas(guardada: PrecioNoche, capacidad: number): string {
  const { porPersonas } = ajustarACapacidad(guardada, capacidad);
  if (!porPersonas) return '';
  if (porPersonas.adicional) return ` para ${textoPersonas(porPersonas.adicional.incluidas)}`;
  return capacidad > 2 ? ' para 2 o más personas' : ' para 2 personas';
}
