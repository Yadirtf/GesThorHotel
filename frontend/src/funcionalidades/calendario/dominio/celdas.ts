import { diasEntre, type Fecha, sumarDias } from '@gesthor/dominio';

import type {
  ApartadaCalendario,
  DejadaCalendario,
  EstadiaCalendario,
  HabitacionCalendario,
} from './calendario';
import { desdeCuando, type DondeEsta, type EstadiaEnHabitacion } from './dejadas';
import { type Hueco, porVender } from './hueco';

interface Lugar {
  /** Medio día en que empieza y cuántos ocupa: se llega y se sale a mitad del día. */
  readonly inicio: number;
  readonly medios: number;
}
/** Lo que ocupa la habitación esas noches. */
type Ocupacion =
  | { readonly tipo: 'estadia'; readonly estadia: EstadiaCalendario }
  | { readonly tipo: 'apartada'; readonly apartada: ApartadaCalendario }
  | {
      readonly tipo: 'dejada';
      readonly dejada: DejadaCalendario;
      /** Dónde está ahora; null si no está en lo que se ve. */
      readonly ahora: EstadiaEnHabitacion | null;
    };

export type Celda =
  | (Lugar &
      Ocupacion & {
        /** Empezó antes, o sigue después, de lo que se ve. */
        readonly vieneDeAntes: boolean;
        readonly sigueDespues: boolean;
      })
  | (Lugar & { readonly tipo: 'hueco'; readonly hueco: Hueco })
  /** Nada que tocar: noches que ya pasaron, medio día suelto o, si está `cerrada`, noches que no se venden. */
  | (Lugar & { readonly tipo: 'nada'; readonly cerrada: boolean });

const nochesDe = (o: Ocupacion) =>
  o.tipo === 'estadia'
    ? { entrada: desdeCuando(o.estadia), salida: o.estadia.salida }
    : o.tipo === 'dejada'
      ? { entrada: o.dejada.desde, salida: o.dejada.hasta }
      : o.apartada;

/** Todo lo que la ocupa, en orden: la API impide que se crucen. */
const ocupacionesDe = (
  { estadias, apartadas, dejadas }: HabitacionCalendario,
  donde: DondeEsta,
): readonly Ocupacion[] =>
  [
    ...estadias.map((estadia) => ({ tipo: 'estadia', estadia }) as const),
    ...apartadas.map((apartada) => ({ tipo: 'apartada', apartada }) as const),
    ...dejadas.map(
      (dejada) => ({ tipo: 'dejada', dejada, ahora: donde.get(dejada.reservaId) ?? null }) as const,
    ),
  ].toSorted((a, b) => (nochesDe(a).entrada < nochesDe(b).entrada ? -1 : 1));

/** La fila de una habitación, de izquierda a derecha y sin dejar espacios. */
export function celdasDe(
  habitacion: HabitacionCalendario,
  {
    desde,
    dias,
    hoy,
    donde,
  }: {
    readonly desde: Fecha;
    readonly dias: number;
    readonly hoy: Fecha;
    readonly donde: DondeEsta;
  },
): readonly Celda[] {
  const fin = dias * 2;
  const medioDe = (fecha: Fecha) => diasEntre(desde, fecha) * 2 + 1;
  const celdas: Celda[] = [];
  let cursor = 0;
  const columnaDe = (fecha: Fecha) => diasEntre(desde, fecha) * 2;
  const nada = (hasta: number, cerrada: boolean) => {
    if (hasta <= cursor) return;
    celdas.push({ tipo: 'nada', cerrada, inicio: cursor, medios: hasta - cursor });
    cursor = hasta;
  };
  const libreHasta = (medio: number) => {
    if (medio <= cursor) return;
    const entrada = sumarDias(desde, Math.floor(cursor / 2));
    const salida = sumarDias(desde, Math.floor(medio / 2));
    const hueco = entrada < salida ? porVender({ entrada, salida }, habitacion, hoy) : null;
    const sinVender = hueco ? columnaDe(hueco.entrada) : medio;
    // Hasta hoy, ya pasó; de hoy en adelante, no se vende.
    if (entrada < salida && salida > hoy) {
      nada(Math.min(sinVender, columnaDe(hoy)), false);
      nada(sinVender, true);
    } else nada(sinVender, false);
    if (hueco) celdas.push({ tipo: 'hueco', hueco, inicio: cursor, medios: medio - cursor });
  };
  for (const ocupacion of ocupacionesDe(habitacion, donde)) {
    const { entrada, salida } = nochesDe(ocupacion);
    const inicio = Math.max(0, medioDe(entrada));
    const termina = Math.min(fin, medioDe(salida));
    if (termina <= inicio) continue;
    libreHasta(inicio);
    celdas.push({
      ...ocupacion,
      ...{ inicio, medios: termina - inicio },
      vieneDeAntes: entrada < desde,
      sigueDespues: medioDe(salida) > fin,
    });
    cursor = termina;
  }
  libreHasta(fin);
  return celdas;
}

export interface NocheLibre {
  readonly noche: Fecha;
  readonly medios: number;
}

/** Las noches de un hueco y cuánto ocupa cada una, para saber cuál se toca. */
export function nochesDelHueco(
  { inicio, medios }: Lugar,
  { entrada, salida }: Hueco,
): readonly NocheLibre[] {
  const cuantas = diasEntre(entrada, salida);
  // La primera puede empezar a mitad del día, y la última llega hasta la mitad del siguiente.
  const primera = 2 - (inicio % 2);
  return Array.from({ length: cuantas }, (_, i) => ({
    noche: sumarDias(entrada, i),
    medios:
      cuantas === 1
        ? medios
        : i === 0
          ? primera
          : i < cuantas - 1
            ? 2
            : medios - primera - 2 * (cuantas - 2),
  }));
}
