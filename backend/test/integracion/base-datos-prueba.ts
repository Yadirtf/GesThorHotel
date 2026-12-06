import { crearConexion } from '../../src/compartido/infraestructura/base-datos/crear-conexion';
import type { ConexionBaseDatos } from '../../src/compartido/infraestructura/base-datos/conexion-base-datos';

/** Conexión a la base de pruebas. Falla claro si no hay DATABASE_URL: estas pruebas no se saltan. */
export function conectarBasePrueba(): ConexionBaseDatos {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'Las pruebas de integración necesitan DATABASE_URL con las migraciones aplicadas',
    );
  }
  return crearConexion(url, { maximoConexiones: 2 });
}
