import type { CasoRegla } from './lintear-fixtures';

const RESERVAS = 'src/funcionalidades/reservas';
const DEPENDENCIAS = 'boundaries/dependencies';

/** Cada regla de capas (eslint/capas.js) y de ciclos (eslint/ciclos.js) con el fixture que la rompe. */
export const CASOS_CAPAS: readonly CasoRegla[] = [
  {
    regla: DEPENDENCIAS,
    archivo: `${RESERVAS}/dominio/viola-dominio-puro.ts`,
    mensaje: /"dominio" no puede depender de "react"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: `${RESERVAS}/aplicacion/viola-aplicacion-sin-detalles.ts`,
    mensaje: /"aplicacion" no puede depender de "infraestructura"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: `${RESERVAS}/infraestructura/viola-infraestructura-sin-presentacion.ts`,
    mensaje: /"infraestructura" no puede depender de "presentacion"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: `${RESERVAS}/presentacion/viola-presentacion-sin-infraestructura.tsx`,
    mensaje: /"presentacion" no puede depender de "infraestructura"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/funcionalidades/facturas/presentacion/viola-api-publica.tsx',
    mensaje: /"presentacion" no puede depender de "dominio"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/funcionalidades/huespedes/index.ts',
    mensaje: /"funcionalidad" no puede depender de "infraestructura"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/app/viola-app-entra-a-internos.ts',
    mensaje: /"app" no puede depender de "infraestructura"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/app/componentes/viola-componente-usa-infraestructura.ts',
    mensaje: /"app-componentes" no puede depender de "compartido-infraestructura"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/compartido/ui/viola-ui-sin-infraestructura.tsx',
    mensaje: /"compartido-ui" no puede depender de "compartido-infraestructura"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/compartido/infraestructura/viola-paquete-no-permitido.ts',
    mensaje: /"compartido-infraestructura" no puede depender de "@tanstack\/react-query"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/compartido/composicion/viola-composicion-conoce-funcionalidades.ts',
    mensaje: /"compartido-composicion" no puede depender de "funcionalidad"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/compartido/composicion/viola-composicion-conoce-app.ts',
    mensaje: /"compartido-composicion" no puede depender de "app"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/compartido/composicion/viola-composicion-usa-componentes.ts',
    mensaje: /"compartido-composicion" no puede depender de "compartido-ui"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: `${RESERVAS}/presentacion/viola-presentacion-usa-composicion.ts`,
    mensaje: /"presentacion" no puede depender de "compartido-composicion"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/app/rutas/viola-ruta-usa-dominio.ts',
    mensaje: /"app-rutas" no puede depender de "@gesthor\/dominio"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/app/rutas/viola-ruta-usa-catalogo.ts',
    mensaje: /"app-rutas" no puede depender de "@gesthor\/catalogo"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/app/rutas/viola-ruta-entra-a-composicion.ts',
    mensaje: /"app-rutas" no puede depender de "funcionalidad"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/compartido/infraestructura/viola-modulo-de-node.ts',
    mensaje: /"compartido-infraestructura" no puede depender de "node:fs"/,
  },
  {
    regla: 'boundaries/no-unknown-files',
    archivo: 'src/otra-carpeta/viola-archivo-desconocido.ts',
    mensaje: /does not belong to any known element/,
  },
  {
    regla: 'boundaries/no-unknown-dependencies',
    archivo: 'src/app/viola-dependencia-desconocida.ts',
    mensaje: /unknown elements/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/funcionalidades/facturas/aplicacion/viola-dominio-ajeno.ts',
    mensaje: /"aplicacion" no puede depender de "dominio"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/funcionalidades/facturas/presentacion/viola-composicion-ajena.tsx',
    mensaje: /"presentacion" no puede depender de "funcionalidad"/,
  },
  {
    regla: DEPENDENCIAS,
    archivo: 'src/compartido/dominio/viola-dominio-compartido-puro.ts',
    mensaje: /"compartido-dominio" no puede depender de "zod"/,
  },
  {
    regla: 'no-restricted-imports',
    archivo: 'src/app/viola-importa-pruebas.ts',
    mensaje: /no importa pruebas ni fixtures/,
  },
  // Una prueba o fixture tampoco pertenece a ninguna capa.
  {
    regla: 'boundaries/no-unknown-dependencies',
    archivo: 'src/app/viola-importa-pruebas.ts',
    mensaje: /unknown elements/,
  },
  { regla: 'import-x/no-cycle', archivo: `${RESERVAS}/dominio/viola-ciclo-a.ts`, mensaje: /cycle/ },
  { regla: 'import-x/no-cycle', archivo: `${RESERVAS}/dominio/viola-ciclo-b.ts`, mensaje: /cycle/ },
];
