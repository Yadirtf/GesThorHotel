import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { crearConexion } from '../../src/compartido/infraestructura/base-datos/crear-conexion';
import { urlBasePrueba } from './url-base-prueba';

/** globalSetup de Vitest: aplica las migraciones dos veces para comprobar que son idempotentes. */
export default async function prepararBase(): Promise<void> {
  const conexion = crearConexion(urlBasePrueba(), { limiteConsultaMs: 0, maximoConexiones: 1 });
  try {
    await migrate(conexion.db, { migrationsFolder: 'migraciones' });
    await migrate(conexion.db, { migrationsFolder: 'migraciones' });
  } finally {
    await conexion.pool.end();
  }
}
