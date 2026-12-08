import { beforeAll, describe, expect, it } from 'vitest';
import { CASOS_ESLINT } from './casos-eslint';
import { coincidencias, lintearFixtures, type MensajeLint } from './lintear-fixtures';

describe('Reglas de ESLint del backend', () => {
  let mensajes: readonly MensajeLint[];

  beforeAll(async () => {
    mensajes = await lintearFixtures();
  }, 60_000);

  it.each(CASOS_ESLINT)('$regla falla como error en $archivo ($mensaje)', (caso) => {
    expect(coincidencias(mensajes, caso)).toHaveLength(1);
  });

  it('el contexto de empresa sí se puede fijar dentro de base-datos/', () => {
    const enBaseDatos = mensajes.filter((m) =>
      m.archivo.startsWith('src/compartido/infraestructura/base-datos/'),
    );
    expect(enBaseDatos).toEqual([]);
  });

  it('cada mensaje corresponde a un caso esperado (sin falsos positivos)', () => {
    const sinCaso = mensajes.filter(
      (m) => !CASOS_ESLINT.some((caso) => coincidencias([m], caso).length === 1),
    );
    expect(sinCaso).toEqual([]);
  });
});
