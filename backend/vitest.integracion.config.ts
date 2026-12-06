import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Pruebas de integración contra un PostgreSQL LOCAL (nunca Neon). Usan DATABASE_URL_PRUEBA y aplican
// las migraciones solas en globalSetup. En CI las corre el job «Integración (PostgreSQL)»; en local:
// DATABASE_URL_PRUEBA=postgresql://usuario@localhost:5432/gesthor_prueba pnpm test:integracion
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    include: ['test/integracion/**/*.test.ts'],
    globalSetup: ['test/integracion/preparar-base.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
