import { defineConfig } from 'drizzle-kit';

// Solo lo usa drizzle-kit para generar migraciones; la app no lo importa.
// Para generar no hace falta base de datos. Para aplicar, usa `pnpm db:migrar`.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/compartido/infraestructura/base-datos/esquema/index.ts',
  out: './migraciones',
  casing: 'snake_case',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
