import type { ConexionBaseDatos } from './conexion-base-datos';

/** Comprueba que la base responde. No toca datos de negocio, por eso no necesita contexto. */
export async function comprobarConexion(conexion: ConexionBaseDatos): Promise<void> {
  await conexion.pool.query('SELECT 1');
}
