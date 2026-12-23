import type { FilaEscrita } from './columnas';
import type { FilaPorCrear } from './importacion';
import { type Inventario, MAXIMO_HABITACIONES, MAXIMO_PISOS } from './inventario';
import { crearLectorDeFilas, type FilaLeida } from './leer-fila';
import { clave } from './resolver-piso';

/** Un tipo escrito en el archivo que la sede no tiene, y en qué filas. */
export interface TipoFaltante {
  readonly nombre: string;
  readonly filas: readonly number[];
}

export interface ErrorFila {
  readonly fila: number;
  readonly texto: string;
}

export interface Revision {
  readonly porCrear: readonly FilaPorCrear[];
  /** Ya están en la sede: no se envían ni se tocan. */
  readonly existentes: readonly string[];
  readonly pisosNuevos: ReadonlySet<string>;
  readonly tiposFaltantes: readonly TipoFaltante[];
  readonly errores: readonly ErrorFila[];
  /** Filas con algo por corregir, contando las de un tipo que falta. */
  readonly filasMalas: number;
  /** La sede no puede tener tantas habitaciones o pisos. */
  readonly tope: string | null;
}

/**
 * Compara el archivo con lo que hay en la sede, con las mismas reglas de la API. Se repite cada vez que cambia el
 * inventario: crear el tipo que faltaba arregla sus filas sin volver a subir nada.
 */
export function revisarFilas(filas: readonly FilaEscrita[], inventario: Inventario): Revision {
  const lector = crearLectorDeFilas(inventario);
  const leidas = filas.map(lector.leer);
  const nuevas = leidas.filter((f) => !f.existe);
  const conProblemas = nuevas.filter((f) => f.errores.length > 0 || f.tipoFaltante !== null);
  const porCrear = nuevas.flatMap(({ fila, numero, tipo, piso, errores, tipoFaltante }) =>
    numero !== null && errores.length === 0 && tipoFaltante === null
      ? [{ fila, numero, tipo, piso }]
      : [],
  );
  return {
    porCrear,
    existentes: leidas.flatMap((f) => (f.existe && f.numero !== null ? [f.numero] : [])),
    pisosNuevos: new Set(lector.pisosNuevos.values()),
    tiposFaltantes: agruparFaltantes(nuevas),
    errores: nuevas.flatMap(({ fila, errores }) => errores.map((texto) => ({ fila, texto }))),
    filasMalas: conProblemas.length,
    tope: topeDe(inventario, nuevas.length, lector.pisosNuevos.size),
  };
}

function agruparFaltantes(leidas: readonly FilaLeida[]): readonly TipoFaltante[] {
  const grupos = new Map<string, { nombre: string; filas: number[] }>();
  for (const { tipoFaltante, fila } of leidas) {
    if (tipoFaltante === null) continue;
    const grupo = grupos.get(clave(tipoFaltante)) ?? { nombre: tipoFaltante, filas: [] };
    grupo.filas.push(fila);
    grupos.set(clave(tipoFaltante), grupo);
  }
  return [...grupos.values()];
}

const sobran = (n: number): string => (n === 1 ? 'sobra 1' : `sobran ${n}`);

function topeDe(
  { habitaciones, pisos }: Inventario,
  nuevas: number,
  nuevos: number,
): string | null {
  const deMas = habitaciones.length + nuevas - MAXIMO_HABITACIONES;
  if (deMas > 0) {
    const hay = habitaciones.length;
    return hay > 0
      ? `Tienes ${hay} y el máximo por sede es ${MAXIMO_HABITACIONES}: ${sobran(deMas)}.`
      : `El máximo por sede es ${MAXIMO_HABITACIONES}: ${sobran(deMas)}.`;
  }
  const pisosDeMas = pisos.length + nuevos - MAXIMO_PISOS;
  return pisosDeMas > 0
    ? `El máximo por sede es ${MAXIMO_PISOS} pisos: ${sobran(pisosDeMas)}.`
    : null;
}
