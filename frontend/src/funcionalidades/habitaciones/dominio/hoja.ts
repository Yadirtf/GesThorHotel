/** Una celda como se lee en pantalla. `esFecha`: Excel convirtió en fecha lo que se escribió («1-2» → 1 de febrero). */
export interface Celda {
  readonly texto: string;
  readonly esFecha: boolean;
}

/** Una fila con algo escrito y su número en Excel. Las celdas vacías no están. */
export interface FilaHoja {
  readonly fila: number;
  readonly celdas: ReadonlyMap<number, Celda>;
}

/**
 * - no-es-excel: otro formato (.xls viejo, .csv, una foto).
 * - ilegible: tiene contraseña o está dañado.
 * - muy-grande: pasa de los topes; no se sigue leyendo.
 */
export type ErrorArchivo = 'no-es-excel' | 'ilegible' | 'muy-grande';
