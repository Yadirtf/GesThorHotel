import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Nombres que representan dinero: nunca pueden tiparse como number. */
const NOMBRES_DINERO =
  '/^(monto|precio|valor|total|saldo|tarifa|subtotal|impuesto|abono|anticipo)/i';

/** Dinero nunca con number: se usa Dinero (bigint en centavos). */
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
    selector: 'CallExpression[callee.name="parseFloat"]',
    message: 'parseFloat pierde precisión; para dinero usa Dinero.deTexto.',
  },
];

/** El contexto de empresa (RLS) solo lo fija ejecutarEnEmpresa (ADR-0005). */
const CONTEXTO_SQL =
  '/set_config|(set|reset)\\s+(local\\s+)?(role|session)|app\\.(empresa_id|sede_id|sedes)/i';
const REGLAS_CONTEXTO = [
  `Literal[value=${CONTEXTO_SQL}]`,
  `TemplateElement[value.raw=${CONTEXTO_SQL}]`,
].map((selector) => ({
  selector,
  message: 'El contexto de empresa solo se fija en base-datos/ejecutar-en-empresa.ts.',
}));
REGLAS_CONTEXTO.push({
  selector: 'MemberExpression[object.name="sql"][property.name="raw"]',
  message:
    'sql.raw permite inyección SQL y con ella saltarse RLS; usa la plantilla sql`...` con parámetros.',
});

export default tseslint.config(
  // Los fixtures de arquitectura violan las reglas a propósito; test/arquitectura los revisa.
  { ignores: ['dist', 'coverage', 'migraciones', 'test/arquitectura/fixtures'] },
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
      'no-restricted-syntax': ['error', ...REGLAS_DINERO, ...REGLAS_CONTEXTO],
    },
  },
  {
    files: [
      'src/compartido/infraestructura/base-datos/**/*.ts',
      'test/**/*.ts',
      'eslint.config.mjs',
    ],
    rules: { 'no-restricted-syntax': ['error', ...REGLAS_DINERO] },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      'max-lines-per-function': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: ['*.config.ts', '*.config.mjs', '.dependency-cruiser*.cjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    // dependency-cruiser solo lee CommonJS: su configuración se arma con require().
    files: ['.dependency-cruiser*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
