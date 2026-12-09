import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Nombres que representan dinero: nunca pueden tiparse como number. */
const NOMBRES_DINERO =
  '/^(monto|precio|valor|total|saldo|tarifa|subtotal|impuesto|abono|anticipo)/i';

/** Dinero nunca con number ni parseFloat: se usa Dinero (bigint en centavos). */
const REGLAS_DINERO = [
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
    selector: 'CallExpression[callee.name=/^(parseFloat|parseInt)$/]',
    message: 'parseFloat y parseInt pierden precisión; para dinero usa Dinero.deTexto.',
  },
];

export default tseslint.config(
  { ignores: ['dist', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      'no-console': 'error',
      eqeqeq: ['error', 'always'],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      'no-restricted-syntax': ['error', ...REGLAS_DINERO],
    },
  },
  {
    // Dominio puro: sin dependencias de ningún tipo (ni Node, ni navegador, ni paquetes).
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^(?!\\.{1,2}/)', message: 'El dominio compartido no tiene dependencias.' },
          ],
        },
      ],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: { 'max-lines-per-function': 'off' },
  },
  {
    files: ['*.config.{ts,mjs}'],
    languageOptions: { globals: globals.node },
    ...tseslint.configs.disableTypeChecked,
  },
);
