import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Sin mapas de código fuente públicos en producción.
    sourcemap: false,
    target: 'es2023',
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./configuracion-pruebas.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // Valor fijo para las pruebas; nunca se usa en producción.
    env: { VITE_API_URL: 'http://api.prueba.local' },
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx',
        'src/**/*.test.{ts,tsx}',
        // Archivos de solo tipos (puertos e interfaces): no tienen código ejecutable.
        'src/**/aplicacion/puertos/**',
        'src/**/*.d.ts',
      ],
      reporter: ['text', 'html', 'lcov'],
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
    },
  },
});
