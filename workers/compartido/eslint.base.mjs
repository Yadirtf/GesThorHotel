import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Configuración de ESLint común a los Workers de borde; cada paquete la extiende. */
export function configuracionWorkers(raiz, extra = []) {
  return tseslint.config(
    { ignores: ['dist', 'coverage', '.wrangler', 'test/arquitectura/fixtures'] },
    js.configs.recommended,
    ...tseslint.configs.strictTypeChecked,
    {
      languageOptions: {
        parserOptions: { projectService: true, tsconfigRootDir: raiz },
      },
      rules: {
        '@typescript-eslint/consistent-type-imports': [
          'error',
          { fixStyle: 'inline-type-imports' },
        ],
        'no-console': 'error',
        eqeqeq: ['error', 'always'],
        '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
        'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
        'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
        'no-restricted-syntax': [
          'error',
          {
            selector: 'CallExpression[callee.name=/^(parseFloat|parseInt)$/]',
            message: 'parseFloat y parseInt pierden precisión; para dinero usa Dinero.deTexto.',
          },
        ],
      },
    },
    { files: ['test/**/*.ts'], rules: { 'max-lines-per-function': 'off' } },
    { files: ['*.config.{ts,mjs}', '*.mjs', '*.cjs'], ...tseslint.configs.disableTypeChecked },
    { files: ['*.config.{ts,mjs}', '*.mjs'], languageOptions: { globals: globals.node } },
    {
      files: ['*.cjs'],
      languageOptions: {
        sourceType: 'commonjs',
        globals: { ...globals.node, ...globals.commonjs },
      },
    },
    ...extra,
  );
}
