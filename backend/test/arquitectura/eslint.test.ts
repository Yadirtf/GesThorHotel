import { beforeAll, describe, expect, it } from 'vitest';
import { lintearFixtures, type MensajeLint } from './ejecutar-reglas';

const RESERVAS = 'src/modulos/reservas';

/** Reglas de ESLint que protegen la arquitectura, el dinero y el aislamiento por empresa. */
const CASOS: readonly { regla: string; archivo: string; mensaje: RegExp }[] = [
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

describe('Reglas de ESLint del backend', () => {
  let mensajes: readonly MensajeLint[];

  beforeAll(async () => {
    mensajes = await lintearFixtures();
  }, 60_000);

  it.each(CASOS)('$regla falla en $archivo ($mensaje)', ({ regla, archivo, mensaje }) => {
    const coincidencias = mensajes.filter(
      (m) => m.regla === regla && m.archivo === archivo && mensaje.test(m.mensaje),
    );
    expect(coincidencias).toHaveLength(1);
  });

  it('el contexto de empresa sí se puede fijar dentro de base-datos/', () => {
    const enBaseDatos = mensajes.filter((m) =>
      m.archivo.startsWith('src/compartido/infraestructura/base-datos/'),
    );
    expect(enBaseDatos).toEqual([]);
  });

  it('solo los fixtures de violación tienen errores (sin falsos positivos)', () => {
    const esperados = new Set(CASOS.map((caso) => caso.archivo));
    expect(mensajes.filter((m) => !esperados.has(m.archivo))).toEqual([]);
  });
});
