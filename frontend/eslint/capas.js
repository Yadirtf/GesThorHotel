// Reglas de capas del frontend con eslint-plugin-boundaries: si una capa importa algo que no
// debe, el lint falla. test/arquitectura demuestra que cada regla sigue fallando.
import { resolve } from 'node:path';
import boundaries from 'eslint-plugin-boundaries';

/** Raíz del frontend (este archivo vive en frontend/eslint/). */
const RAIZ = resolve(import.meta.dirname, '..');

/** Captura de la funcionalidad de origen, para exigir que el destino sea la misma. */
const mismaFuncionalidad = { funcionalidad: '{{ from.element.captured.funcionalidad }}' };

/** Lo contrario: el destino debe ser una funcionalidad distinta a la de origen. */
const otraFuncionalidad = { funcionalidad: '!{{ from.element.captured.funcionalidad }}' };

/** Atajo: selector de elementos locales por tipo (y opcionalmente por funcionalidad). */
const elemento = (tipo, captured) => ({
  element: captured ? { type: tipo, captured } : { type: tipo },
});

/** Atajo: destinos permitidos (locales o externos) dentro de un `allow`. */
const hacia = (...destinos) => destinos.map((destino) => ({ to: destino }));

/** Atajo: selector de paquetes externos de npm permitidos. */
const paquetes = (...fuentes) => ({ module: { origin: 'external', source: fuentes } });

/** Elementos de la arquitectura. El orden importa: gana el primer patrón que coincide. */
const elementosArquitectura = [
  { type: 'app', pattern: 'src/app' },
  { type: 'compartido-dominio', pattern: 'src/compartido/dominio' },
  { type: 'compartido-infraestructura', pattern: 'src/compartido/infraestructura' },
  { type: 'compartido-ui', pattern: 'src/compartido/ui' },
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

/** La API pública de una funcionalidad: su index.ts. */
const apiFuncionalidad = (captured) => ({
  element: {
    type: 'funcionalidad',
    fileInternalPath: 'index.ts',
    ...(captured ? { captured } : {}),
  },
});

/** La composición de una funcionalidad (fábricas de infraestructura y proveedor): solo para app/. */
const composicionFuncionalidad = () => ({
  element: { type: 'funcionalidad', fileInternalPath: 'composicion.ts' },
});

/** Qué puede importar cada capa. Todo lo que no esté aquí queda prohibido. */
const politicasDependencias = [
  {
    from: { file: { categories: 'entrada' } },
    allow: hacia(elemento('app'), paquetes('react', 'react-dom')),
  },
  {
    // Solo app/ conoce todas las capas: entra a cada funcionalidad por index.ts o composicion.ts.
    from: elemento('app'),
    allow: hacia(
      elemento('compartido-dominio'),
      elemento('compartido-infraestructura'),
      elemento('compartido-ui'),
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
      elemento('dominio', mismaFuncionalidad),
      elemento('aplicacion', mismaFuncionalidad),
      elemento('infraestructura', mismaFuncionalidad),
      elemento('presentacion', mismaFuncionalidad),
    ),
  },
  {
    // Dominio puro: sin React, TanStack, HTTP, zod ni otras capas.
    from: elemento('dominio'),
    allow: hacia(elemento('compartido-dominio')),
  },
  {
    from: elemento('aplicacion'),
    allow: hacia(elemento('dominio', mismaFuncionalidad), elemento('compartido-dominio')),
  },
  {
    // Implementa los puertos de aplicación; nunca conoce la presentación.
    from: elemento('infraestructura'),
    allow: hacia(
      elemento('aplicacion', mismaFuncionalidad),
      elemento('dominio', mismaFuncionalidad),
      elemento('compartido-dominio'),
      elemento('compartido-infraestructura'),
      paquetes('zod'),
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
      elemento('compartido-ui'),
      apiFuncionalidad(otraFuncionalidad),
      paquetes('react', '@tanstack/react-query'),
    ),
  },
  {
    from: elemento('compartido-infraestructura'),
    allow: hacia(elemento('compartido-dominio'), paquetes('zod')),
  },
  {
    from: elemento('compartido-ui'),
    allow: hacia(elemento('compartido-dominio'), paquetes('react', 'clsx', 'tailwind-merge')),
  },
  {
    // Las pruebas pueden usar las herramientas de prueba, además de lo que permita su capa.
    from: { file: { categories: 'prueba' } },
    allow: hacia(paquetes('vitest', '@testing-library/*')),
  },
];

export const reglasCapas = {
  files: ['src/**/*.{ts,tsx}'],
  plugins: { boundaries },
  settings: {
    'boundaries/root-path': RAIZ,
    'boundaries/legacy-templates': false,
    'boundaries/elements': elementosArquitectura,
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
  },
};
