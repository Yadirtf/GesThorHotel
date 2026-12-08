import { beforeAll, describe, expect, it } from 'vitest';
import { CASOS_CAPAS } from './casos-capas';
import { CASOS_CODIGO } from './casos-codigo';
import { coincidencias, lintearFixtures, type MensajeLint } from './lintear-fixtures';

describe('Reglas de ESLint del frontend ante violaciones a propósito', () => {
  let mensajes: readonly MensajeLint[];

  beforeAll(async () => {
    mensajes = await lintearFixtures();
  }, 60_000);

  it.each(CASOS_CAPAS)('capas: $regla falla en $archivo', (caso) => {
    expect(coincidencias(mensajes, caso)).toHaveLength(1);
  });

  it.each(CASOS_CODIGO)('código: $regla falla en $archivo ($mensaje)', (caso) => {
    expect(coincidencias(mensajes, caso)).toHaveLength(1);
  });

  it('el código válido de los fixtures no tiene errores (sin falsos positivos)', () => {
    const esperados = new Set([...CASOS_CAPAS, ...CASOS_CODIGO].map((caso) => caso.archivo));
    expect(mensajes.filter((m) => !esperados.has(m.archivo))).toEqual([]);
  });

  it('cada error de los fixtures corresponde a un caso esperado', () => {
    const casos = [...CASOS_CAPAS, ...CASOS_CODIGO];
    const sinCaso = mensajes.filter(
      (m) => !casos.some((caso) => coincidencias([m], caso).length === 1),
    );
    expect(sinCaso).toEqual([]);
  });
});
