import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { ConexionBaseDatos } from './conexion-base-datos';

const MAXIMO_CONEXIONES = 10;
const ESPERA_CONEXION_MS = 10_000;
const LIMITE_CONSULTA_MS = 15_000;

/** Crea el pool contra Neon. La conexión se abre de forma perezosa en la primera consulta. */
export function crearConexion(url: string): ConexionBaseDatos {
  const pool = new Pool({
    connectionString: url,
    max: MAXIMO_CONEXIONES,
    connectionTimeoutMillis: ESPERA_CONEXION_MS,
    statement_timeout: LIMITE_CONSULTA_MS,
    idleTimeoutMillis: 30_000,
  });
  return { pool, db: drizzle({ client: pool, casing: 'snake_case' }) };
}
