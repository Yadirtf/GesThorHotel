import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

import { paginaEstatica } from './plugins/pagina-estatica';
import { sinSenal } from './plugins/sin-senal';

export default defineConfig({
  plugins: [
    // Rutas por archivo: cada archivo de src/app/rutas/ es una ruta y el árbol se genera solo.
    tanstackRouter({
      target: 'react',
      routesDirectory: './src/app/rutas',
      generatedRouteTree: './src/app/enrutador/arbol-rutas.gen.ts',
      routeFileIgnorePattern: '\\.test\\.',
      quoteStyle: 'single',
      semicolons: true,
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
    paginaEstatica(),
    sinSenal({ apagado: process.env.SIN_SENAL_APAGADO === 'true' }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Sin mapas de código fuente públicos en producción.
    sourcemap: false,
    // Nada se incrusta como data: (Vite lo hace por defecto con archivos de menos de 4 KB): la CSP solo
    // permite fuentes e imágenes del propio dominio, y una fuente incrustada se bloquearía sin aviso.
    assetsInlineLimit: 0,
    target: 'es2023',
    // Dos páginas: la aplicación y la de presentación (/hoteles), que sale como HTML sin JavaScript.
    rolldownOptions: { input: ['index.html', 'hoteles.html'] },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'aplicacion',
          environment: 'jsdom',
          setupFiles: ['./configuracion-pruebas.ts'],
          include: ['src/**/*.test.{ts,tsx}'],
          // Sus módulos ES no se declaran como tales y Node solo no los abre.
          server: { deps: { inline: ['@zxing/library'] } },
        },
      },
      {
        // Corre ESLint sobre fixtures con violaciones a propósito: necesita Node, no el DOM.
        extends: true,
        test: {
          name: 'arquitectura',
          environment: 'node',
          include: ['test/arquitectura/*.test.ts'],
        },
      },
    ],
    // Valor fijo para las pruebas; nunca se usa en producción.
    env: { VITE_API_URL: 'http://api.prueba.local' },
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx',
        'src/app/sin-senal/sw.ts',
        'src/**/*.test.{ts,tsx}',
        // Archivos de solo tipos (puertos e interfaces): no tienen código ejecutable.
        'src/**/aplicacion/puertos/**',
        'src/**/*.d.ts',
        // Árbol de rutas generado por @tanstack/router-plugin.
        'src/app/enrutador/arbol-rutas.gen.ts',
        // Tipos del contrato: generados (contrato-api.gen.ts) o solo de tipos (contrato-api.ts).
        'src/compartido/infraestructura/http/contrato-api*.ts',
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
