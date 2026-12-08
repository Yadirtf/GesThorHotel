import type { CasoRegla } from './lintear-fixtures';

const DOMINIO = 'src/funcionalidades/reservas/dominio';

/** Reglas de tamaño, dinero y seguridad del navegador, con el fixture que rompe cada una. */
export const CASOS_CODIGO: readonly CasoRegla[] = [
  { regla: 'max-lines', archivo: `${DOMINIO}/viola-tamano.ts`, mensaje: /200/ },
  { regla: 'max-lines-per-function', archivo: `${DOMINIO}/viola-tamano.ts`, mensaje: /60/ },
  {
    regla: 'no-restricted-syntax',
    archivo: `${DOMINIO}/viola-dinero.ts`,
    mensaje: /nunca con number/,
  },
  { regla: 'no-restricted-syntax', archivo: `${DOMINIO}/viola-dinero.ts`, mensaje: /parseFloat/ },
  {
    regla: 'no-restricted-syntax',
    archivo: 'src/compartido/ui/viola-html-crudo.tsx',
    mensaje: /dangerouslySetInnerHTML/,
  },
  {
    regla: 'no-restricted-globals',
    archivo: 'src/compartido/infraestructura/viola-almacenamiento.ts',
    mensaje: /localStorage/,
  },
  {
    regla: 'no-restricted-properties',
    archivo: 'src/compartido/infraestructura/viola-almacenamiento.ts',
    mensaje: /sessionStorage/,
  },
];
