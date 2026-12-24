import { Dinero } from '@gesthor/dominio';

import { conPlan, ofrecibles, type TipoOfrecible } from './cotizacion';
import { MAXIMO_POR_ENVIO } from './grupo';
import type { PlanOfrecido } from './planes';
import type { Cotizacion } from './reserva';

/** Cuántas de un tipo y cuántas personas en cada una. */
export interface Eleccion {
  readonly cuantas: number;
  readonly personas: number;
}
export type Elecciones = Readonly<Record<string, Eleccion>>;

/** Con cuántas personas se pregunta para saber qué tipos hay: con una caben en todos. */
export const PERSONAS_BASE = 1;
const LO_NORMAL = 2;

/** Un tipo que se puede agregar al grupo, con lo elegido y lo que vale cada habitación así. */
export interface Linea extends Eleccion {
  readonly tipoId: string;
  readonly nombre: string;
  readonly capacidad: number;
  readonly libres: number;
  /** null: todavía no se sabe cuánto vale con esas personas. */
  readonly cotizada: TipoOfrecible | null;
}

const personasDe = (elecciones: Elecciones, tipo: TipoOfrecible): number =>
  elecciones[tipo.tipoId]?.personas ?? Math.min(LO_NORMAL, tipo.capacidad);

/** Con cuántas personas hay que preguntar el precio, sin repetir. */
export const personasPorCotizar = (
  base: Cotizacion | null,
  elecciones: Elecciones,
): readonly number[] =>
  base
    ? [...new Set(ofrecibles(base).map((tipo) => personasDe(elecciones, tipo)))]
        .filter((personas) => personas !== PERSONAS_BASE)
        .toSorted((a, b) => a - b)
    : [];

export function lineasDe(
  porPersonas: ReadonlyMap<number, Cotizacion>,
  elecciones: Elecciones,
): readonly Linea[] {
  const base = porPersonas.get(PERSONAS_BASE);
  if (!base) return [];
  return ofrecibles(base).map((tipo) => {
    const personas = personasDe(elecciones, tipo);
    const cotizacion = porPersonas.get(personas);
    const { tipoId, nombre, capacidad } = tipo;
    const cotizada = cotizacion
      ? (ofrecibles(cotizacion).find((t) => t.tipoId === tipoId) ?? null)
      : null;
    const cuantas = elecciones[tipoId]?.cuantas ?? 0;
    return {
      ...{ tipoId, nombre, capacidad, cuantas, personas, cotizada },
      libres: cotizada?.libres ?? tipo.libres,
    };
  });
}

/** Lo elegido de un tipo que entretanto dejó de ofrecerse. */
export const perdidas = (
  base: Cotizacion | null,
  elecciones: Elecciones,
): readonly { readonly tipoId: string; readonly nombre: string }[] => {
  if (!base) return [];
  const hay = new Set(ofrecibles(base).map(({ tipoId }) => tipoId));
  return Object.entries(elecciones)
    .filter(([tipoId, { cuantas }]) => cuantas > 0 && !hay.has(tipoId))
    .map(([tipoId]) => ({
      tipoId,
      nombre: base.tipos.find((t) => t.tipoId === tipoId)?.nombre ?? 'Una de las que elegiste',
    }));
};

export const cuantasElegidas = (elecciones: Elecciones): number =>
  Object.values(elecciones).reduce((suma, { cuantas }) => suma + cuantas, 0);

export const noAlcanza = ({ cuantas, libres }: Linea): boolean => cuantas > libres;

/** Lo elegido, bajando a lo que queda lo que ya no alcanza. */
export const ajustadas = (lineas: readonly Linea[], elecciones: Elecciones): Elecciones => ({
  ...elecciones,
  ...Object.fromEntries(
    lineas
      .filter(noAlcanza)
      .map(({ tipoId, libres, personas }) => [tipoId, { cuantas: libres, personas }]),
  ),
});

/** Hasta dónde sube el contador: lo libre, sin pasar del tope por envío. */
export const maximoDe = (linea: Linea, elegidas: number): number =>
  Math.min(linea.libres, linea.cuantas + MAXIMO_POR_ENVIO - elegidas);

/** Lo que valen todas, con la tarifa normal y con cada plan; null si falta algún precio o no hay ninguna. */
export function sumaDe(
  lineas: readonly Linea[],
  planes: readonly PlanOfrecido[],
): Pick<TipoOfrecible, 'total' | 'planes'> | null {
  const elegidas = lineas.filter(({ cuantas }) => cuantas > 0);
  if (elegidas.length === 0) return null;
  const sumar = (plan: PlanOfrecido | null): Dinero | null =>
    elegidas.reduce<Dinero | null>((suma, { cotizada, cuantas }) => {
      const una = cotizada && conPlan(cotizada, plan);
      return suma && una ? suma.sumar(una.total.multiplicar(BigInt(cuantas))) : null;
    }, Dinero.cero());
  const total = sumar(null);
  return (
    total && {
      total,
      planes: planes.flatMap((plan) => {
        const suma = sumar(plan);
        return suma ? [{ planId: plan.planId, total: suma }] : [];
      }),
    }
  );
}
