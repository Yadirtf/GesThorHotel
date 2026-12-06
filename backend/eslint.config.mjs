import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Nombres que representan dinero: nunca pueden tiparse como number. */
const NOMBRES_DINERO =
  '/^(monto|precio|valor|total|saldo|tarifa|subtotal|impuesto|abono|anticipo)/i';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'migraciones'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': 'error',
      eqeqeq: ['error', 'always'],
      // Archivos pequeños y de responsabilidad única.
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      // Dinero nunca con number: se usa Dinero (bigint en centavos).
      'no-restricted-syntax': [
        'error',
        ...[
          `TSPropertySignature[key.name=${NOMBRES_DINERO}] TSNumberKeyword`,
          `PropertyDefinition[key.name=${NOMBRES_DINERO}] TSNumberKeyword`,
          `Identifier[name=${NOMBRES_DINERO}] > TSTypeAnnotation > TSNumberKeyword`,
          `TSParameterProperty Identifier[name=${NOMBRES_DINERO}] TSNumberKeyword`,
        ].map((selector) => ({
          selector,
          message: 'El dinero se representa con Dinero (bigint en centavos), nunca con number.',
        })),
        {
          selector: 'CallExpression[callee.name="parseFloat"]',
          message: 'parseFloat pierde precisión; para dinero usa Dinero.deTexto.',
        },
      ],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      'max-lines-per-function': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: ['*.config.ts', '*.config.mjs', '.dependency-cruiser.cjs'],
    ...tseslint.configs.disableTypeChecked,
  },
);
