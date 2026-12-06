import { defineConfig } from 'drizzle-kit';

// Solo lo usa drizzle-kit para generar migraciones; la app no lo importa.
// Para generar no hace falta base de datos. Para aplicar, usa `pnpm db:migrar`.
export default defineConfig({
  dialect: 'postgresql',
  // Cada módulo define sus tablas en infraestructura/persistencia/*.tabla.ts; no hay un archivo central.
  schema: './src/modulos/*/infraestructura/persistencia/*.tabla.ts',
  out: './migraciones',
  casing: 'snake_case',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
