import { exito, fallo } from '@gesthor/dominio';

import type { LibroExcel } from '../../aplicacion/puertos/libro-excel';
import { MAXIMO_ARCHIVO } from './topes';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Lector propio sobre `fflate`. Se descarga solo cuando alguien lo usa: casi nadie sube un Excel dos veces. */
export const libroExcel: LibroExcel = {
  async leer(archivo) {
    // Antes de traerlo a la memoria: en un celular, un archivo enorme cierra la pestaña.
    if (archivo.size > MAXIMO_ARCHIVO) return fallo('muy-grande');
    const lector = await import('./leer-hoja').catch(() => null);
    if (!lector) return fallo('sin-conexion');
    // Un archivo en la nube del celular puede dejar de estar disponible entre elegirlo y leerlo.
    const bytes = await archivo.arrayBuffer().catch(() => null);
    return bytes ? lector.leerHoja(new Uint8Array(bytes)) : fallo('ilegible');
  },
  async crearPlantilla(tipos) {
    const creador = await import('./crear-plantilla').catch(() => null);
    if (!creador) return fallo('sin-conexion');
    return exito(new Blob([creador.crearPlantilla(tipos)], { type: XLSX }));
  },
};
