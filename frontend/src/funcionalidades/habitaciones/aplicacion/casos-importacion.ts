import type { Resultado } from '@gesthor/dominio';

import { type FilaEscrita, leerColumnas } from '../dominio/columnas';
import type { ErrorLectura } from '../dominio/importacion';
import type { LibroExcel } from './puertos/libro-excel';
import type { ServicioImportacion } from './puertos/servicio-importacion';

export interface CasosImportacion extends ServicioImportacion, Pick<LibroExcel, 'crearPlantilla'> {
  /** Lo escrito en el archivo, sin compararlo todavía con la sede. */
  readonly leerArchivo: (archivo: Blob) => Promise<Resultado<readonly FilaEscrita[], ErrorLectura>>;
}

export function crearCasosImportacion(
  servicio: ServicioImportacion,
  libro: LibroExcel,
): CasosImportacion {
  return {
    ...servicio,
    crearPlantilla: libro.crearPlantilla,
    async leerArchivo(archivo) {
      const hoja = await libro.leer(archivo);
      return hoja.ok ? leerColumnas(hoja.valor) : hoja;
    },
  };
}
