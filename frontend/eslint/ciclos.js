// Sin ciclos de importación en el frontend: un ciclo une capas o funcionalidades que deberían
// estar separadas y rompe el orden de carga. test/arquitectura demuestra que la regla falla.
import { resolve } from 'node:path';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';

const RAIZ = resolve(import.meta.dirname, '..');
const { settings: ajustesTypeScript } = importX.flatConfigs.typescript;

export const reglasCiclos = {
  files: ['src/**/*.{ts,tsx}'],
  plugins: { 'import-x': importX },
  settings: {
    // Sin el parser de TypeScript la regla no puede leer los archivos importados y no ve ciclos.
    'import-x/extensions': ajustesTypeScript['import-x/extensions'],
    'import-x/parsers': ajustesTypeScript['import-x/parsers'],
    'import-x/resolver-next': [
      createTypeScriptImportResolver({ project: resolve(RAIZ, 'tsconfig.json') }),
    ],
  },
  rules: {
    // Los paquetes de npm no forman ciclos con nuestro código: no se recorren.
    'import-x/no-cycle': ['error', { ignoreExternal: true }],
  },
};
