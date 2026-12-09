import type { Transaccion } from './transaccion';

/**
 * Transacción con el rol gesthor_worker, sin contexto de empresa: solo sirve para las tablas de
 * plataforma que ese rol tiene permitidas (outbox y registro de eventos). En las tablas de negocio
 * RLS no muestra nada sin contexto, así que no puede leer datos de ninguna empresa (ADR-0009).
 */
export interface EjecutorPlataforma {
  ejecutar<T>(trabajo: (tx: Transaccion) => Promise<T>): Promise<T>;
}

/** Token de inyección. Es null sin DATABASE_URL_DESPACHADOR: entonces las colas no arrancan. */
export const EJECUTOR_PLATAFORMA = Symbol('EjecutorPlataforma');
