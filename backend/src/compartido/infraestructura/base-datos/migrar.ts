import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { crearConexion } from './crear-conexion';

/**
 * Aplica las migraciones pendientes de backend/migraciones.
 * Lo ejecuta el flujo de despliegue antes de redesplegar la API, con la URL directa (sin pooler) de Neon.
 */
async function migrar(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL para aplicar migraciones');
  const conexion = crearConexion(url, { limiteConsultaMs: 0, maximoConexiones: 1 });
  try {
    await migrate(conexion.db, { migrationsFolder: 'migraciones' });
    process.stdout.write('Migraciones aplicadas\n');
  } finally {
    await conexion.pool.end();
  }
}

migrar().catch((error: unknown) => {
  process.stderr.write(
    `Error al migrar: ${error instanceof Error ? error.message : 'desconocido'}\n`,
  );
  process.exit(1);
});
