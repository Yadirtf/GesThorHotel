// Reglas de capas del frontend con eslint-plugin-boundaries: si una capa importa algo que no
// debe, el lint falla. test/arquitectura demuestra que cada regla sigue fallando.
import { resolve } from 'node:path';
import boundaries from 'eslint-plugin-boundaries';
import {
  apiFuncionalidad,
  composicionFuncionalidad,
  elemento,
  hacia,
  mismaFuncionalidad,
  otraFuncionalidad,
  paquetes,
} from './selectores.js';

/** Raíz del frontend (este archivo vive en frontend/eslint/). */
const RAIZ = resolve(import.meta.dirname, '..');

/**
 * Dominio compartido del workspace (paquetes/dominio): Dinero, Porcentaje, Resultado. No tiene
 * dependencias, así que toda capa que puede usar el dominio también puede usarlo.
 */
const DOMINIO_COMPARTIDO = paquetes('@gesthor/dominio');

/** Precios y módulos que se venden (ADR-0011): los conoce el dominio, y la presentación los muestra. */
const CATALOGO = paquetes('@gesthor/catalogo');

/** Elementos de la arquitectura. El orden importa: gana el primer patrón que coincide. */
const elementosArquitectura = [
  // Páginas: componen componentes públicos; nunca entran a la composición de una funcionalidad.
  { type: 'app-rutas', pattern: 'src/app/rutas' },
  // Presentación propia de app/ (portada, marca, preferencias): como una ruta, sin infraestructura.
  { type: 'app-componentes', pattern: 'src/app/{componentes,preferencias}' },
  { type: 'app', pattern: 'src/app' },
  { type: 'compartido-dominio', pattern: 'src/compartido/dominio' },
  { type: 'compartido-infraestructura', pattern: 'src/compartido/infraestructura' },
  { type: 'compartido-ui', pattern: 'src/compartido/ui' },
  // Contrato entre cada composicion.ts y app/: descriptor y definirFuncionalidad.
  { type: 'compartido-composicion', pattern: 'src/compartido/composicion' },
  { type: 'dominio', pattern: 'src/funcionalidades/*/dominio', capture: ['funcionalidad'] },
  { type: 'aplicacion', pattern: 'src/funcionalidades/*/aplicacion', capture: ['funcionalidad'] },
  {
    type: 'infraestructura',
    pattern: 'src/funcionalidades/*/infraestructura',
    capture: ['funcionalidad'],
  },
  {
    type: 'presentacion',
    pattern: 'src/funcionalidades/*/presentacion',
    capture: ['funcionalidad'],
  },
  // Raíz de cada funcionalidad: su único archivo válido es index.ts (API pública).
  { type: 'funcionalidad', pattern: 'src/funcionalidades/*', capture: ['funcionalidad'] },
];

/** Clasificación por archivo (un archivo puede tener varias categorías). */
const archivosArquitectura = [
  { category: 'entrada', pattern: 'src/main.tsx' },
  { category: 'prueba', pattern: '**/*.test.{ts,tsx}' },
];

/** Qué puede importar cada capa. Todo lo que no esté aquí queda prohibido. */
const politicasDependencias = [
  {
    from: { file: { categories: 'entrada' } },
    allow: hacia(elemento('app'), paquetes('react', 'react-dom')),
  },
  {
    from: elemento('app-rutas'),
    allow: hacia(
      elemento('app'),
      elemento('app-componentes'),
      elemento('compartido-ui'),
      apiFuncionalidad(),
      paquetes('react', '@tanstack/react-router'),
    ),
  },
  {
    // Solo app/ conoce todas las capas: entra a cada funcionalidad por index.ts o composicion.ts.
    from: elemento('app-componentes'),
    allow: hacia(
      elemento('app-componentes'),
      elemento('compartido-ui'),
      apiFuncionalidad(),
      paquetes('react', '@tanstack/react-router'),
    ),
  },
  {
    from: elemento('app'),
    allow: hacia(
      elemento('app-componentes'),
      elemento('compartido-dominio'),
      elemento('compartido-infraestructura'),
      elemento('compartido-ui'),
      elemento('compartido-composicion'),
      elemento('app-rutas'),
      apiFuncionalidad(),
      composicionFuncionalidad(),
      { module: { origin: 'external' } },
    ),
  },
  {
    // index.ts es la API pública para otras funcionalidades: tipos de dominio y componentes.
    // Nunca expone infraestructura.
    from: apiFuncionalidad(),
    allow: hacia(
      elemento('dominio', mismaFuncionalidad),
      elemento('aplicacion', mismaFuncionalidad),
      elemento('presentacion', mismaFuncionalidad),
    ),
  },
  {
    // composicion.ts reúne lo que app/ necesita para construir e inyectar la funcionalidad.
    from: composicionFuncionalidad(),
    allow: hacia(
      elemento('compartido-composicion'),
      elemento('dominio', mismaFuncionalidad),
      elemento('aplicacion', mismaFuncionalidad),
      elemento('infraestructura', mismaFuncionalidad),
      elemento('presentacion', mismaFuncionalidad),
    ),
  },
  {
    // Dominio puro: sin React, TanStack, HTTP, zod ni otras capas.
    from: elemento('dominio'),
    allow: hacia(elemento('compartido-dominio'), DOMINIO_COMPARTIDO, CATALOGO),
  },
  {
    from: elemento('aplicacion'),
    allow: hacia(
      elemento('dominio', mismaFuncionalidad),
      elemento('compartido-dominio'),
      DOMINIO_COMPARTIDO,
      CATALOGO,
    ),
  },
  {
    // Implementa los puertos de aplicación; nunca conoce la presentación.
    from: elemento('infraestructura'),
    allow: hacia(
      elemento('aplicacion', mismaFuncionalidad),
      elemento('dominio', mismaFuncionalidad),
      elemento('compartido-dominio'),
      DOMINIO_COMPARTIDO,
      elemento('compartido-infraestructura'),
      // fflate: abre y arma el zip de un .xlsx en el dispositivo, sin dependencias (#78).
      // @zxing/library: lee en el dispositivo el código de la cédula, sin WebAssembly (#98).
      paquetes('zod', 'fflate', '@zxing/library'),
    ),
  },
  {
    // Recibe los casos de uso inyectados desde app/; nunca importa infraestructura.
    // Puede usar otra funcionalidad solo a través de su index.ts.
    from: elemento('presentacion'),
    allow: hacia(
      elemento('aplicacion', mismaFuncionalidad),
      elemento('dominio', mismaFuncionalidad),
      elemento('compartido-dominio'),
      DOMINIO_COMPARTIDO,
      CATALOGO,
      elemento('compartido-ui'),
      apiFuncionalidad(otraFuncionalidad),
      paquetes('react', '@tanstack/react-query'),
    ),
  },
  {
    from: elemento('compartido-infraestructura'),
    allow: hacia(
      elemento('compartido-dominio'),
      DOMINIO_COMPARTIDO,
      paquetes('zod', '@sentry/browser'),
    ),
  },
  {
    // Solo tipos y el pegamento de React: nunca conoce una funcionalidad concreta ni app/.
    from: elemento('compartido-composicion'),
    allow: hacia(
      elemento('compartido-dominio'),
      DOMINIO_COMPARTIDO,
      elemento('compartido-infraestructura'),
      // Los nombres de los iconos, para que cada entrada del menú use uno que existe (#68).
      { element: { type: 'compartido-ui', fileInternalPath: 'iconos.tsx' } },
      paquetes('react'),
    ),
  },
  {
    from: elemento('compartido-ui'),
    allow: hacia(
      elemento('compartido-dominio'),
      DOMINIO_COMPARTIDO,
      // uqr: dibuja el QR del segundo factor en el navegador, sin red ni dependencias (#62).
      paquetes('react', 'clsx', 'tailwind-merge', 'uqr'),
    ),
  },
  {
    // Las pruebas pueden usar las herramientas de prueba, además de lo que permita su capa.
    from: { file: { categories: 'prueba' } },
    allow: hacia(paquetes('vitest', '@testing-library/*', 'axe-core'), {
      module: { origin: 'core', source: ['node:fs', 'node:path'] },
    }),
  },
];

export const reglasCapas = {
  files: ['src/**/*.{ts,tsx}'],
  plugins: { boundaries },
  settings: {
    'boundaries/root-path': RAIZ,
    'boundaries/legacy-templates': false,
    'boundaries/elements': elementosArquitectura,
    // pnpm enlaza los paquetes del workspace fuera de frontend/: se tratan como paquetes externos.
    'boundaries/flag-as-external': { customSourcePatterns: ['@gesthor/*'] },
    'boundaries/files': archivosArquitectura,
    'import/resolver': {
      typescript: { project: `${RAIZ}/tsconfig.json` },
    },
  },
  rules: {
    'boundaries/dependencies': [
      'error',
      {
        default: 'disallow',
        checkAllOrigins: true,
        message:
          'Arquitectura limpia: "{{ from.element.type }}" no puede depender de "{{ to.element.type }}{{ to.module.source }}". Revisa las reglas en frontend/README.md.',
        policies: politicasDependencias,
      },
    ],
    // Todo archivo de src debe pertenecer a una capa conocida.
    'boundaries/no-unknown-files': 'error',
    'boundaries/no-unknown-dependencies': 'error',
    // El código de producción nunca importa pruebas ni fixtures (que violan reglas a propósito).
    'no-restricted-imports': [
      'error',
      { patterns: [{ regex: '(^|/)test/', message: 'src/ no importa pruebas ni fixtures.' }] },
    ],
  },
};
