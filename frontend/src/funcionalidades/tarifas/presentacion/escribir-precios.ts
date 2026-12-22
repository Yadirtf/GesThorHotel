import { cifrasDeDinero } from '@/compartido/ui/dinero-escrito';

import type { PrecioDeTipo, PreciosEscritos, Tipo } from '../dominio/tarifas';

/** Un campo por tipo, con el precio que ya tenga. */
export const escribirPrecios = (
  tipos: readonly Tipo[],
  precios: readonly PrecioDeTipo[],
): PreciosEscritos =>
  Object.fromEntries(
    tipos.map(({ tipoId }) => {
      const previo = precios.find((p) => p.tipoId === tipoId);
      return [tipoId, previo ? cifrasDeDinero(previo.precio) : ''];
    }),
  );
