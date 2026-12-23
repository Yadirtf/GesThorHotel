import { diasEntre, type Fecha, sumarDias } from '@gesthor/dominio';

import type { EstadiaCalendario, HabitacionCalendario } from './calendario';
import { type Hueco, porVender } from './hueco';

interface Lugar {
  /** Medio día en que empieza y cuántos ocupa: se llega y se sale a mitad del día. */
  readonly inicio: number;
  readonly medios: number;
}
export type Celda =
  | (Lugar & {
      readonly tipo: 'estadia';
      readonly estadia: EstadiaCalendario;
      /** Empezó antes, o sigue después, de lo que se ve. */
      readonly vieneDeAntes: boolean;
      readonly sigueDespues: boolean;
    })
  | (Lugar & { readonly tipo: 'hueco'; readonly hueco: Hueco })
  /** Nada que tocar: noches que ya pasaron, medio día suelto o, si está `cerrada`, noches que no se venden. */
  | (Lugar & { readonly tipo: 'nada'; readonly cerrada: boolean });

/** La fila de una habitación, de izquierda a derecha y sin dejar espacios: las estadías nunca se cruzan. */
export function celdasDe(
  habitacion: HabitacionCalendario,
  { desde, dias, hoy }: { readonly desde: Fecha; readonly dias: number; readonly hoy: Fecha },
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
  for (const estadia of habitacion.estadias) {
    const inicio = Math.max(0, medioDe(estadia.entrada));
    const termina = Math.min(fin, medioDe(estadia.salida));
    if (termina <= inicio) continue;
    libreHasta(inicio);
    celdas.push({
      ...{ tipo: 'estadia', estadia, inicio, medios: termina - inicio },
      vieneDeAntes: estadia.entrada < desde,
      sigueDespues: medioDe(estadia.salida) > fin,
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
