import { type Apartadas } from './apartadas';
import { MAXIMO_POR_ENVIO } from './grupo';
import type { Elecciones } from './lineas-grupo';
import type { Cotizacion } from './reserva';

const LO_NORMAL = 2;

/**
 * Lo que vale hoy, pero ofreciendo solo lo que el grupo tiene apartado. La estancia mínima no aplica: esas noches se le
 * prometieron al apartarlas.
 */
export function soloLoApartado(cotizacion: Cotizacion, { habitaciones }: Apartadas): Cotizacion {
  const suyas = new Map(habitaciones.map(({ tipoId, cuantas }) => [tipoId, cuantas]));
  return {
    ...cotizacion,
    estanciaMinima: null,
    otrasFechas: [],
    tipos: cotizacion.tipos.flatMap((tipo) => {
      const libres = suyas.get(tipo.tipoId);
      return libres === undefined ? [] : [{ ...tipo, libres }];
    }),
  };
}

/** Lo usual es que confirmen todas: se empieza con ellas, hasta donde deja un envío. */
export function todasLasApartadas({ habitaciones }: Apartadas): Elecciones {
  let quedan = MAXIMO_POR_ENVIO;
  return Object.fromEntries(
    habitaciones.flatMap(({ tipoId, cuantas }) => {
      const caben = Math.min(cuantas, quedan);
      quedan -= caben;
      return caben > 0 ? [[tipoId, { cuantas: caben, personas: LO_NORMAL }]] : [];
    }),
  );
}
