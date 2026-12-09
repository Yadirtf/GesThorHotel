// Configuración de ESLint (flat config).
// Además de las reglas de TypeScript y React, impone la arquitectura limpia del frontend:
// capas (eslint/capas.js), ciclos de importación (eslint/ciclos.js) y dinero (eslint/dinero.js).
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { reglasCapas } from './eslint/capas.js';
import { reglasCiclos } from './eslint/ciclos.js';
import { REGLA_PARSE_FLOAT, REGLAS_DINERO } from './eslint/dinero.js';

export default defineConfig([
  // Los fixtures de arquitectura violan las reglas a propósito; test/arquitectura los revisa.
  globalIgnores([
    'dist',
    'coverage',
    'node_modules',
    'test/arquitectura/fixtures',
    // Generado por @tanstack/router-plugin desde src/app/rutas/.
    'src/app/enrutador/arbol-rutas.gen.ts',
    // Generado por openapi-typescript desde backend/openapi.json (pnpm contrato:generar).
    'src/compartido/infraestructura/http/contrato-api.gen.ts',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // Seguridad: sin HTML crudo y sin guardar datos sensibles en el navegador.
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Prohibido dangerouslySetInnerHTML: riesgo de XSS.',
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'No guardes tokens ni datos sensibles en localStorage.' },
        {
          name: 'sessionStorage',
          message: 'No guardes tokens ni datos sensibles en sessionStorage.',
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'localStorage', message: 'No uses localStorage.' },
        { object: 'window', property: 'sessionStorage', message: 'No uses sessionStorage.' },
      ],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      // Archivos pequeños y de responsabilidad única (igual que el backend).
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Dinero nunca con number: se usa Dinero (bigint en centavos).
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Prohibido dangerouslySetInnerHTML: riesgo de XSS.',
        },
        ...REGLAS_DINERO,
        REGLA_PARSE_FLOAT,
      ],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: { 'max-lines-per-function': 'off' },
  },
  reglasCapas,
  reglasCiclos,
  {
    files: ['*.{js,ts}', 'eslint/*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
]);
