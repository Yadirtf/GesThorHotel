/**
 * Reglas de arquitectura limpia del backend. Si una falla, el pipeline falla.
 * Una excepción solo se permite con un ADR y se anota aquí con su número.
 */
const CAPAS_EXTERNAS = '(infraestructura|presentacion)';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'dominio-puro',
      comment: 'El dominio no depende de frameworks, ORM, HTTP, SDKs ni de otras capas.',
      severity: 'error',
      from: { path: '/dominio/' },
      to: {
        pathNot: ['/dominio/'],
      },
    },
    {
      name: 'aplicacion-sin-detalles',
      comment:
        'La aplicación solo depende del dominio y de sus propios puertos; nada de frameworks.',
      severity: 'error',
      from: { path: '/aplicacion/' },
      to: {
        pathNot: ['/dominio/', '/aplicacion/'],
      },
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
    { name: 'sin-ciclos', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'sin-huerfanos',
      severity: 'warn',
      from: {
        orphan: true,
        pathNot: ['\\.d\\.ts$', '(^|/)index\\.ts$', 'main\\.ts$', 'migrar\\.ts$'],
      },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    exclude: { path: '\\.test\\.ts$' },
  },
};
