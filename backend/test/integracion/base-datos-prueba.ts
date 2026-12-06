import type { ConexionBaseDatos } from '../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import { crearConexion } from '../../src/compartido/infraestructura/base-datos/crear-conexion';
import { urlBasePrueba } from './url-base-prueba';

/** Conexión a la base local de pruebas. Falla claro si no está configurada: estas pruebas no se saltan. */
export function conectarBasePrueba(): ConexionBaseDatos {
  return crearConexion(urlBasePrueba(), { maximoConexiones: 2 });
}
