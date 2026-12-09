/**
 * Reglas de arquitectura limpia del backend. Si una falla, el pipeline falla.
 * Una excepción solo se permite con un ADR y se anota aquí con su número.
 */
const CAPAS_EXTERNAS = '(infraestructura|presentacion)';
/** Dominio compartido del workspace (paquetes/dominio): sin dependencias, permitido en todas las capas. */
const DOMINIO_COMPARTIDO = '^node_modules/@gesthor/dominio/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'dominio-puro',
      comment:
        'El dominio no depende de frameworks, ORM, HTTP, SDKs ni de otras capas; solo de @gesthor/dominio.',
      severity: 'error',
      from: { path: '^src/(compartido|modulos/[^/]+)/dominio/' },
      to: {
        pathNot: ['^src/(compartido|modulos/[^/]+)/dominio/', DOMINIO_COMPARTIDO],
      },
    },
    {
      name: 'aplicacion-sin-detalles',
      comment:
        'La aplicación solo depende del dominio y de sus propios puertos; nada de frameworks.',
      severity: 'error',
      from: { path: '^src/(compartido|modulos/[^/]+)/aplicacion/' },
      to: {
        pathNot: ['^src/(compartido|modulos/[^/]+)/(dominio|aplicacion)/', DOMINIO_COMPARTIDO],
      },
    },
    {
      name: 'paquetes-solo-por-nombre',
      comment:
        'Los paquetes del workspace se importan por su nombre (@gesthor/...), nunca por ruta (ADR-0007).',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^(\\.\\./)+paquetes/' },
    },
    {
      name: 'infraestructura-sin-presentacion',
      severity: 'error',
      from: { path: '/infraestructura/' },
      to: { path: '/presentacion/' },
    },
    {
      name: 'presentacion-sin-infraestructura',
      comment: 'La presentación recibe la infraestructura por inyección, nunca la importa.',
      severity: 'error',
      from: { path: '/modulos/[^/]+/presentacion/' },
      to: { path: '/infraestructura/' },
    },
    {
      name: 'modulos-solo-por-api-publica',
      comment:
        'Un módulo habla con otro por su index.ts o por eventos, nunca por sus archivos internos.',
      severity: 'error',
      from: { path: '^src/modulos/([^/]+)/' },
      to: {
        path: '^src/modulos/([^/]+)/.+',
        pathNot: ['^src/modulos/$1/', '^src/modulos/[^/]+/index\\.ts$'],
      },
    },
    {
      name: 'compartido-no-conoce-modulos',
      severity: 'error',
      from: { path: '^src/compartido/' },
      to: { path: '^src/modulos/' },
    },
    {
      name: `compartido-capas-${CAPAS_EXTERNAS}`,
      comment: 'Las capas internas de compartido tampoco importan infraestructura ni presentación.',
      severity: 'error',
      from: { path: '^src/compartido/(dominio|aplicacion)/' },
      to: { path: `^src/compartido/${CAPAS_EXTERNAS}/` },
    },
    {
      name: 'solo-capas-conocidas-en-modulos',
      comment:
        'Dentro de un módulo solo existen dominio/, aplicacion/, infraestructura/, presentacion/, *.module.ts e index.ts.',
      severity: 'error',
      from: {
        path: '^src/modulos/[^/]+/(?!(dominio|aplicacion|infraestructura|presentacion)/|[^/]+\\.module\\.ts$|index\\.ts$)',
      },
      to: {},
    },
    {
      name: 'solo-capas-conocidas-en-compartido',
      severity: 'error',
      from: { path: '^src/compartido/(?!(dominio|aplicacion|infraestructura|presentacion)/)' },
      to: {},
    },
    {
      name: 'orm-solo-en-infraestructura',
      comment: 'Drizzle y el driver de PostgreSQL solo se usan en infraestructura (ADR-0003).',
      severity: 'error',
      from: { pathNot: ['/infraestructura/'] },
      to: { path: 'node_modules/(drizzle-orm|drizzle-kit|pg|pg-pool)/' },
    },
    {
      name: 'driver-solo-en-base-datos',
      comment:
        'El driver de PostgreSQL y el cliente node-postgres de Drizzle solo se usan en base-datos/: nadie crea su propio pool (ADR-0005).',
      severity: 'error',
      from: { pathNot: ['^src/compartido/infraestructura/base-datos/'] },
      to: {
        path: 'node_modules/(pg|pg-pool|drizzle-orm/node-postgres)/',
        dependencyTypesNot: ['type-only'],
      },
    },
    {
      name: 'pool-solo-en-base-datos',
      comment:
        'Nadie fuera de base-datos/ toca el pool ni crea conexiones: se usa EJECUTOR_EMPRESA, que fija el contexto de empresa (ADR-0005).',
      severity: 'error',
      from: { pathNot: ['^src/compartido/infraestructura/base-datos/'] },
      to: {
        path: '^src/compartido/infraestructura/base-datos/(conexion-base-datos|crear-conexion|ejecutar-en-empresa|comprobar-conexion)\\.ts$',
      },
    },
    {
      name: 'sentry-solo-en-observabilidad',
      comment:
        'El SDK de Sentry solo se usa en observabilidad/, detrás del puerto ReportadorErrores, que limpia datos personales antes de enviar.',
      severity: 'error',
      from: { pathNot: ['^src/compartido/infraestructura/observabilidad/'] },
      to: { path: 'node_modules/@sentry/' },
    },
    {
      name: 'contrato-solo-en-presentacion',
      comment:
        'Los decoradores de OpenAPI describen HTTP: solo en presentacion/ y en arranque/ (generador de openapi.json).',
      severity: 'error',
      from: { pathNot: ['/presentacion/', '^src/arranque/'] },
      to: { path: 'node_modules/@nestjs/swagger/' },
    },
    {
      name: 'index-sin-detalles',
      comment: 'La API pública de un módulo no expone su infraestructura ni su presentación.',
      severity: 'error',
      from: { path: '^src/modulos/[^/]+/index\\.ts$' },
      to: { path: '/(infraestructura|presentacion)/' },
    },
    {
      name: 'compartido-presentacion-sin-infraestructura',
      severity: 'error',
      from: { path: '^src/compartido/presentacion/' },
      to: { path: '^src/compartido/infraestructura/' },
    },
    {
      name: 'sin-dependencias-de-desarrollo',
      comment: 'El código de producción no importa devDependencies (no existen en Render).',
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
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: 'src-no-importa-test',
      comment:
        'El código de producción nunca importa pruebas ni fixtures (que violan reglas a propósito).',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^test/' },
    },
    { name: 'sin-ciclos', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'sin-huerfanos',
      severity: 'warn',
      from: {
        orphan: true,
        pathNot: [
          '\\.d\\.ts$',
          '(^|/)index\\.ts$',
          'main\\.ts$',
          'migrar\\.ts$',
          'generar-openapi\\.ts$',
        ],
      },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Los paquetes del workspace se ven como dependencias npm (node_modules/@gesthor/...), no como
    // archivos de ../paquetes: así se les aplican las mismas reglas que a cualquier paquete.
    preserveSymlinks: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['require', 'node', 'default'],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    exclude: { path: '\\.test\\.ts$' },
  },
};
