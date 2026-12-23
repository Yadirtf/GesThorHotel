import { type Carga, valorSimple } from './leer-carga';
import type { CampoCambiado, Cambio } from './movimiento';

/** Los campos cuyo valor es distinto entre dos fotos de lo mismo. */
export const diferencias = (
  campos: readonly CampoCambiado[],
  antes: Carga,
  despues: Carga,
): readonly Cambio[] =>
  campos
    .map((campo) => ({
      campo,
      de: null,
      antes: valorSimple(antes[campo]),
      despues: valorSimple(despues[campo]),
    }))
    .filter((c) => c.antes !== c.despues);
