import type { ContextoEmpresa } from '../../dominio/contexto-empresa';
import type { Transaccion } from './transaccion';

/**
 * Lo que reciben los adaptadores de persistencia para tocar datos de negocio. No da acceso al pool:
 * toda consulta corre dentro de una transacción con el contexto de empresa fijado (ADR-0005).
 */
export interface EjecutorEmpresa {
  ejecutar<T>(contexto: ContextoEmpresa, trabajo: (tx: Transaccion) => Promise<T>): Promise<T>;
}

/** Token de inyección. Su valor es null cuando DATABASE_URL no está configurada (solo en desarrollo). */
export const EJECUTOR_EMPRESA = Symbol('EjecutorEmpresa');

/** Comprobación de que la base responde; null si no está configurada. */
export type ComprobarBaseDatos = (() => Promise<void>) | null;

export const COMPROBAR_BASE_DATOS = Symbol('ComprobarBaseDatos');
