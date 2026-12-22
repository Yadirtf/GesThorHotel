import type { Dinero } from '@gesthor/dominio';

import { cifrasDeDinero } from '@/compartido/ui/dinero-escrito';

import { ajustarACapacidad, type PrecioNoche } from '../dominio/precio-por-personas';
import type { PrecioDeTipo, PrecioEscrito, PreciosEscritos, Tipo } from '../dominio/tarifas';

/** Lo más común en un hotel: el precio es para la pareja. */
const INCLUIDAS = 2;

type Forma = PrecioNoche | null;

const ajustada = (precios: readonly PrecioDeTipo[], { tipoId, capacidad }: Tipo): Forma => {
  const precio = precios.find((p) => p.tipoId === tipoId);
  return precio ? ajustarACapacidad(precio, capacidad) : null;
};
const cifras = (monto: Dinero | null | undefined): string => (monto ? cifrasDeDinero(monto) : '');

/** Los dos montos, solo cifras. Lo que el normal cobra y esta temporada no, se dice en vez de quedar vacío. */
function montosDe(suya: Forma, normal: PrecioEscrito['normal']) {
  if (!suya?.porPersonas) return { una: '', adicional: '' };
  const { una, adicional } = suya.porPersonas;
  return {
    una: cifras(una ?? (normal.una ? suya.precio : null)),
    adicional: cifras(adicional?.precio) || (normal.adicional ? '0' : ''),
  };
}

function escribir(suya: Forma, normal: Forma, capacidad: number): PrecioEscrito {
  const forma = suya ?? normal;
  const delNormal = {
    una: cifras(normal?.porPersonas?.una),
    adicional: cifras(normal?.porPersonas?.adicional?.precio),
  };
  return {
    capacidad,
    precio: cifras(suya?.precio),
    segunPersonas: Boolean(forma?.porPersonas),
    incluidas: forma?.porPersonas?.adicional?.incluidas ?? INCLUIDAS,
    ...montosDe(suya, delNormal),
    normal: delNormal,
  };
}

/** Lo que ya tenga cada tipo. En una temporada sin precio propio, la forma de cobrar del normal, con los campos vacíos. */
export const escribirPrecios = (
  tipos: readonly Tipo[],
  precios: readonly PrecioDeTipo[],
  normales: readonly PrecioDeTipo[] = [],
): PreciosEscritos =>
  Object.fromEntries(
    tipos.map((tipo) => [
      tipo.tipoId,
      escribir(ajustada(precios, tipo), ajustada(normales, tipo), tipo.capacidad),
    ]),
  );
