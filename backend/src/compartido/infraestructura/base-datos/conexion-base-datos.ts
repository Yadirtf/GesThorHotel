import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';

/** Conexión compartida: el pool de pg y el cliente de Drizzle sobre ese pool. */
export interface ConexionBaseDatos {
  readonly pool: Pool;
  readonly db: NodePgDatabase;
}

/** Token de inyección. Su valor es null cuando DATABASE_URL no está configurada (solo en desarrollo). */
export const CONEXION_BASE_DATOS = Symbol('ConexionBaseDatos');

/** Conexión con el rol gesthor_worker (DATABASE_URL_DESPACHADOR); null si no está configurada. */
export const CONEXION_DESPACHADOR = Symbol('ConexionDespachador');

/** Conexión con el rol gesthor_sesion (DATABASE_URL_SESION); null si no está configurada. */
export const CONEXION_SESION = Symbol('ConexionSesion');
