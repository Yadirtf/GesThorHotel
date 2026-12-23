import type { Resultado } from '@gesthor/dominio';

import type { ErrorArchivo, FilaHoja } from '../../dominio/hoja';

/** Leer y escribir .xlsx en el dispositivo: el archivo nunca sale de él. */
export interface LibroExcel {
  /** `sin-conexion`: el lector se descarga la primera vez que se usa y no se pudo. */
  readonly leer: (
    archivo: Blob,
  ) => Promise<Resultado<readonly FilaHoja[], ErrorArchivo | 'sin-conexion'>>;
  readonly crearPlantilla: (tipos: readonly string[]) => Promise<Resultado<Blob, 'sin-conexion'>>;
}
