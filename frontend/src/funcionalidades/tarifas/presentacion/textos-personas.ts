import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { ajustarACapacidad } from '../dominio/precio-por-personas';
import type { PrecioNoche, Tramo } from '../dominio/precio-por-personas';

/** «2 personas», «De 2 a 4 personas». */
export const textoTramo = ({ desde, hasta }: Pick<Tramo, 'desde' | 'hasta'>): string =>
  desde === hasta ? textoPersonas(desde) : `De ${desde} a ${textoPersonas(hasta)}`;

/** Para la lista de hoy, un dato por renglón: a cuántas cubre el precio grande y qué cambia. Nada si es fijo. */
export function renglonesPersonas(guardada: PrecioNoche, capacidad: number): readonly string[] {
  const noche = ajustarACapacidad(guardada, capacidad);
  if (!noche.porPersonas) return [];
  const { una, adicional } = noche.porPersonas;
  return [
    paraCuantas(noche, capacidad).trim().replace(/^p/, 'P'),
    ...(una ? [`Una sola persona: ${textoDinero(una)}`] : []),
    ...(adicional ? [`Cada adicional: ${textoDinero(adicional.precio)}`] : []),
  ];
}

/** « para 2 personas» tras un monto que cambia según las personas; vacío si es fijo. */
export function paraCuantas(guardada: PrecioNoche, capacidad: number): string {
  const { porPersonas } = ajustarACapacidad(guardada, capacidad);
  if (!porPersonas) return '';
  if (porPersonas.adicional) return ` para ${textoPersonas(porPersonas.adicional.incluidas)}`;
  return capacidad > 2 ? ' para 2 o más personas' : ' para 2 personas';
}
