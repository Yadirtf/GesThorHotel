/**
 * Reglas de arquitectura limpia de cada Worker de borde (workers/<nombre>/src). Si una falla, el CI falla.
 * Una excepción solo se permite con un ADR y se anota aquí con su número.
 */
/** Dominio compartido del workspace: sin dependencias, permitido en todas las capas. */
const DOMINIO_COMPARTIDO = '(^|/)node_modules/@gesthor/dominio/';
const CAPAS = '(dominio|aplicacion|infraestructura|presentacion)';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'dominio-puro',
      comment:
        'El dominio no depende de Hono, Workers, SDKs ni de otras capas; solo de @gesthor/dominio.',
      severity: 'error',
      from: { path: '^src/dominio/' },
      to: { pathNot: ['^src/dominio/', DOMINIO_COMPARTIDO] },
    },
    {
      name: 'aplicacion-sin-detalles',
      comment: 'La aplicación solo depende del dominio y de sus puertos.',
      severity: 'error',
      from: { path: '^src/aplicacion/' },
      to: { pathNot: ['^src/(dominio|aplicacion)/', DOMINIO_COMPARTIDO] },
    },
    {
      name: 'presentacion-sin-infraestructura',
      comment: 'La presentación recibe la infraestructura por la composición, nunca la importa.',
      severity: 'error',
      from: { path: '^src/presentacion/' },
      to: { path: '^src/infraestructura/' },
    },
    {
      name: 'infraestructura-sin-presentacion',
      severity: 'error',
      from: { path: '^src/infraestructura/' },
      to: { path: '^src/presentacion/' },
    },
    {
      name: 'solo-capas-conocidas',
      comment:
        'En src/ solo existen las cuatro capas, composicion.ts e index.ts (la entrada del Worker).',
      severity: 'error',
      from: { path: `^src/(?!${CAPAS}/|composicion\\.ts$|index\\.ts$)` },
      to: {},
    },
    {
      name: 'composicion-solo-desde-entrada',
      comment: 'Solo index.ts arma el Worker; las capas no conocen la composición.',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/index\\.ts$' },
      to: { path: '^src/(composicion|index)\\.ts$' },
    },
    {
      name: 'sin-modulos-de-node',
      comment: 'Los Workers corren en workerd sin nodejs_compat: nada de módulos de Node.',
      severity: 'error',
      from: { path: '^src/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'paquetes-solo-por-nombre',
      comment:
        'Los paquetes del workspace se importan por su nombre (@gesthor/...), nunca por ruta.',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^(\\.\\./)+', pathNot: '(^|/)node_modules/' },
    },
    {
      name: 'sin-dependencias-de-desarrollo',
      comment: 'El código del Worker no importa devDependencies (salvo tipos).',
      severity: 'error',
      from: { path: '^src/' },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'sin-paquetes-fuera-de-package-json',
      severity: 'error',
      from: {},
      to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] },
    },
    {
      name: 'sin-imports-irresolubles',
      comment:
        '`cloudflare:workers` lo pone workerd y solo lo usa la entrada (Durable Objects, #76).',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true, pathNot: '^cloudflare:workers$' },
    },
    {
      name: 'cloudflare-solo-en-la-entrada',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/index\\.ts$' },
      to: { path: '^cloudflare:' },
    },
    {
      name: 'src-no-importa-test',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^test/' },
    },
    { name: 'sin-ciclos', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    preserveSymlinks: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'workerd', 'worker', 'browser', 'default'],
      extensions: ['.ts', '.js'],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    exclude: { path: '\\.test\\.ts$' },
  },
};
