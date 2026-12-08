import type { CasoLint } from './lintear-fixtures';

const RESERVAS = 'src/modulos/reservas';

/** Reglas de ESLint que protegen la arquitectura, el dinero y el aislamiento por empresa. */
export const CASOS_ESLINT: readonly CasoLint[] = [
  { regla: 'max-lines', archivo: `${RESERVAS}/dominio/viola-tamano.ts`, mensaje: /200/ },
  {
    regla: 'max-lines-per-function',
    archivo: `${RESERVAS}/dominio/viola-tamano.ts`,
    mensaje: /60/,
  },
  {
    regla: 'no-restricted-syntax',
    archivo: `${RESERVAS}/dominio/viola-dinero.ts`,
    mensaje: /nunca con number/,
  },
  {
    regla: 'no-restricted-syntax',
    archivo: `${RESERVAS}/dominio/viola-dinero.ts`,
    mensaje: /parseFloat/,
  },
  {
    regla: 'no-restricted-syntax',
    archivo: `${RESERVAS}/infraestructura/viola-contexto-sql.ts`,
    mensaje: /contexto de empresa solo se fija/,
  },
  {
    regla: 'no-restricted-syntax',
    archivo: `${RESERVAS}/infraestructura/viola-contexto-sql.ts`,
    mensaje: /sql\.raw/,
  },
];
