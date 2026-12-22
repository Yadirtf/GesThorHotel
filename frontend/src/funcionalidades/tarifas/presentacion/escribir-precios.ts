import { cifrasDeDinero } from '@/compartido/ui/dinero-escrito';

import { ajustarACapacidad } from '../dominio/precio-por-personas';
import type { PrecioDeTipo, PrecioEscrito, PreciosEscritos, Tipo } from '../dominio/tarifas';

/** Lo más común en un hotel: el precio es para la pareja. */
const INCLUIDAS = 2;

/** Lo que ya tenga cada tipo. En una temporada sin precio propio, la forma de cobrar del normal, con los campos vacíos. */
export const escribirPrecios = (
  tipos: readonly Tipo[],
  precios: readonly PrecioDeTipo[],
  normales: readonly PrecioDeTipo[] = [],
): PreciosEscritos =>
  Object.fromEntries(
    tipos.map(({ tipoId, capacidad }) => {
      const suyo = precios.find((p) => p.tipoId === tipoId);
      const modelo = suyo ?? normales.find((p) => p.tipoId === tipoId);
      const forma = modelo ? ajustarACapacidad(modelo, capacidad) : null;
      const { una, adicional } = forma?.porPersonas ?? { una: null, adicional: null };
      const cifras = (monto: Parameters<typeof cifrasDeDinero>[0] | null | undefined) =>
        suyo && monto ? cifrasDeDinero(monto) : '';
      const escrito: PrecioEscrito = {
        capacidad,
        precio: cifras(forma?.precio),
        segunPersonas: Boolean(forma?.porPersonas),
        incluidas: adicional?.incluidas ?? INCLUIDAS,
        una: cifras(una),
        adicional: cifras(adicional?.precio),
      };
      return [tipoId, escrito];
    }),
  );
