import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Pruebas de integración contra PostgreSQL real. Necesitan DATABASE_URL con las migraciones aplicadas.
// En CI las corre el job «Integración (PostgreSQL)»; en local: pnpm db:migrar && pnpm test:integracion.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    include: ['test/integracion/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
