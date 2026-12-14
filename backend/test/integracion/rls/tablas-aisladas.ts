import type { TablaAislada } from './probar-aislamiento';
import { crearCuentaDePrueba } from './semillas';

/**
 * Registro de tablas de negocio. Cada tabla nueva se agrega aquí: aislamiento.test.ts le corre
 * probarAislamiento y catalogo.test.ts falla si una tabla de public no está en esta lista.
 */
export const TABLAS_AISLADAS: readonly TablaAislada[] = [
  // Una fila por empresa: la plantilla insertaría varias. La cubre aislamiento-empresas.test.ts.
  { tabla: 'empresas', conSede: false, pruebaPropia: 'aislamiento-empresas.test.ts' },
  {
    tabla: 'sedes',
    conSede: false,
    columnas: { nombre: 'Sede de prueba', ciudad: 'Santa Marta', habitaciones: 12 },
    columnaEditable: 'nombre',
    sinBorrar: true,
  },
  {
    tabla: 'miembros',
    conSede: false,
    columnas: async () => ({ cuenta_id: await crearCuentaDePrueba() }),
    columnaEditable: 'estado',
    sinBorrar: true,
  },
];
