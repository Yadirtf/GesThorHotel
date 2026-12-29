import type { Calendario, HabitacionCalendario } from './calendario';
import { type Celda, celdasDe } from './celdas';
import { dondeEsta } from './dejadas';
import { agrupar } from './grupos';
import { diasDe } from './ventana';

export interface FilaCuadricula {
  readonly habitacion: HabitacionCalendario;
  readonly celdas: readonly Celda[];
  /** Su lugar entre todas las de la cuadrícula. */
  readonly indice: number;
}
export interface GrupoCuadricula {
  readonly id: string;
  readonly nombre: string;
  readonly filas: readonly FilaCuadricula[];
}

export function cuadriculaDe(
  calendario: Calendario,
  por: 'piso' | 'tipo',
): readonly GrupoCuadricula[] {
  const { desde, hasta, hoy } = calendario;
  const lugar = { desde, hoy, dias: diasDe(desde, hasta).length, donde: dondeEsta(calendario) };
  let indice = 0;
  return agrupar(calendario, por).map(({ id, nombre, habitaciones }) => ({
    ...{ id, nombre },
    filas: habitaciones.map((habitacion) => ({
      ...{ habitacion, celdas: celdasDe(habitacion, lugar) },
      indice: indice++,
    })),
  }));
}

/** Dónde está una celda: su fila entre todas y su posición en ella. */
export interface Posicion {
  readonly fila: number;
  readonly celda: number;
}

/** De quien ya no está en lo que se ve no hay nada que abrir. */
export const seToca = (celda: Celda | undefined): boolean =>
  celda !== undefined &&
  celda.tipo !== 'nada' &&
  !(celda.tipo === 'dejada' && celda.ahora === null);

/** La primera que se puede tocar desde `inicio`, hacia adelante o hacia atrás. */
function enFila({ celdas }: FilaCuadricula, inicio: number, paso: 1 | -1): number | null {
  for (let i = inicio; i >= 0 && i < celdas.length; i += paso) if (seToca(celdas[i])) return i;
  return null;
}

export function primera(filas: readonly FilaCuadricula[]): Posicion | null {
  for (const [fila, contenido] of filas.entries()) {
    const celda = enFila(contenido, 0, 1);
    if (celda !== null) return { fila, celda };
  }
  return null;
}

/** La que queda debajo de donde se estaba; si ahí no hay nada que tocar, la más cercana de esa fila. */
function masCercana({ celdas }: FilaCuadricula, medio: number): number | null {
  const lejos = ({ inicio, medios }: Celda) =>
    Math.max(0, inicio - medio, medio - (inicio + medios - 1));
  let elegida: number | null = null;
  for (const [i, celda] of celdas.entries()) {
    const previa = elegida === null ? undefined : celdas[elegida];
    if (seToca(celda) && (!previa || lejos(celda) < lejos(previa))) elegida = i;
  }
  return elegida;
}

/** A dónde lleva una tecla, como en una hoja de cálculo; null si no se mueve. */
export function mover(
  filas: readonly FilaCuadricula[],
  { fila, celda }: Posicion,
  tecla: string,
): Posicion | null {
  const actual = filas[fila];
  const origen = actual?.celdas[celda];
  if (!actual || !origen) return null;
  const horizontal = { ArrowRight: 1, ArrowLeft: -1 } as const;
  if (tecla === 'ArrowRight' || tecla === 'ArrowLeft') {
    const nueva = enFila(actual, celda + horizontal[tecla], horizontal[tecla]);
    return nueva === null ? null : { fila, celda: nueva };
  }
  if (tecla === 'Home' || tecla === 'End') {
    const nueva =
      tecla === 'Home' ? enFila(actual, 0, 1) : enFila(actual, actual.celdas.length - 1, -1);
    return nueva === null ? null : { fila, celda: nueva };
  }
  if (tecla !== 'ArrowDown' && tecla !== 'ArrowUp') return null;
  const paso = tecla === 'ArrowDown' ? 1 : -1;
  for (let i = fila + paso; i >= 0 && i < filas.length; i += paso) {
    const destino = filas[i];
    const nueva = destino ? masCercana(destino, origen.inicio) : null;
    if (nueva !== null) return { fila: i, celda: nueva };
  }
  return null;
}
