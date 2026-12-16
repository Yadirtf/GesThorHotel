import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Ataques de caja negra contra la API compilada, en modo producción, sobre un PostgreSQL LOCAL (nunca Neon
// ni la API publicada). globalSetup levanta el entorno y lo apaga al terminar. En local:
// pnpm build && DATABASE_URL_PRUEBA=postgresql://usuario@localhost:5432/gesthor_prueba pnpm test:ataque
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    include: ['test/ataque/**/*.ataque.test.ts'],
    globalSetup: ['test/ataque/entorno.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
