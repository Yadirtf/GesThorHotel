import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { ConexionBaseDatos } from './conexion-base-datos';

export interface OpcionesConexion {
  /** Límite por consulta en ms; 0 lo desactiva (solo para migraciones). */
  readonly limiteConsultaMs?: number;
  readonly maximoConexiones?: number;
  /** Se llama cuando Neon cierra una conexión inactiva (p. ej. al escalar a cero). */
  readonly alErrorInactivo?: (error: Error) => void;
}

/** Crea el pool contra Neon. La conexión se abre de forma perezosa en la primera consulta. */
export function crearConexion(url: string, opciones: OpcionesConexion = {}): ConexionBaseDatos {
  const pool = new Pool({
    connectionString: url,
    max: opciones.maximoConexiones ?? 10,
    connectionTimeoutMillis: 10_000,
    statement_timeout: opciones.limiteConsultaMs ?? 15_000,
    idleTimeoutMillis: 30_000,
  });
  // Sin este manejador, un error en una conexión inactiva tumbaría el proceso.
  pool.on('error', (error) => opciones.alErrorInactivo?.(error));
  return { pool, db: drizzle({ client: pool, casing: 'snake_case' }) };
}
