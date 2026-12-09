import type { ConexionBaseDatos } from './conexion-base-datos';
import type { EjecutorPlataforma } from './ejecutor-plataforma';
import { consultarEstadoRol } from './verificacion-rol';

interface Avisos {
  warn(mensaje: string): void;
}

const ROL_DESPACHADOR = 'gesthor_worker';

/** true si la conexión usa gesthor_worker y no se salta RLS. Lanza si la base no responde. */
async function rolCorrecto(conexion: ConexionBaseDatos): Promise<boolean> {
  const { rows } = await conexion.pool.query<{ usuario: string }>('SELECT current_user AS usuario');
  if (rows[0]?.usuario !== ROL_DESPACHADOR) return false;
  return !(await consultarEstadoRol(conexion)).saltaRls;
}

/**
 * Ejecutor del despachador. Solo con gesthor_worker: con cualquier otro rol (el dueño, por ejemplo) no lo
 * entrega y las colas quedan apagadas. Si la base no responde al arrancar, lo entrega pero no ejecuta nada
 * hasta verificar el rol (falla cerrado y lo reintenta en cada uso).
 */
export async function crearEjecutorPlataforma(
  conexion: ConexionBaseDatos | null,
  avisos: Avisos,
): Promise<EjecutorPlataforma | null> {
  if (!conexion) return null;
  const rechazar = () =>
    avisos.warn(`DATABASE_URL_DESPACHADOR debe usar ${ROL_DESPACHADOR}. Colas apagadas.`);
  let verificado = false;
  try {
    if (!(await rolCorrecto(conexion))) {
      rechazar();
      return null;
    }
    verificado = true;
  } catch {
    avisos.warn('No se pudo verificar el rol del despachador; se verificará antes de usarlo');
  }
  return {
    async ejecutar(trabajo) {
      if (!verificado) {
        if (!(await rolCorrecto(conexion))) {
          rechazar();
          throw new Error('El rol del despachador no es gesthor_worker');
        }
        verificado = true;
      }
      return conexion.db.transaction(trabajo);
    },
  };
}
