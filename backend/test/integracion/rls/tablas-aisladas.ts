import type { TablaAislada } from './probar-aislamiento';

/**
 * Registro de tablas de negocio. Cada tabla nueva se agrega aquí: aislamiento.test.ts le corre
 * probarAislamiento y catalogo.test.ts falla si una tabla de public no está en esta lista.
 */
export const TABLAS_AISLADAS: readonly TablaAislada[] = [];
