import { beforeAll, describe, expect, it } from 'vitest';
import { CASOS_DEPENDENCIAS, type CasoDependencia } from './casos-dependencias';
import { cruzarDependencias, type ResultadoCruce, type Violacion } from './cruzar-dependencias';

const cumple = (violacion: Violacion, caso: CasoDependencia): boolean =>
  violacion.regla === caso.regla &&
  violacion.desde === caso.desde &&
  violacion.severidad === (caso.severidad ?? 'error');

describe('Reglas de capas del backend (dependency-cruiser)', () => {
  let resultado: ResultadoCruce;

  beforeAll(async () => {
    resultado = await cruzarDependencias();
  }, 60_000);

  it.each(CASOS_DEPENDENCIAS)('la regla $regla falla ante $desde', (caso) => {
    expect(resultado.violaciones.filter((v) => cumple(v, caso)).length).toBeGreaterThan(0);
  });

  it('toda regla configurada tiene un fixture que la rompe', () => {
    const cubiertas = new Set(CASOS_DEPENDENCIAS.map((caso) => caso.regla));
    expect(resultado.reglasConfiguradas.filter((regla) => !cubiertas.has(regla))).toEqual([]);
  });

  it('ninguna regla se borró ni se renombró sin actualizar esta prueba', () => {
    const configuradas = new Set(resultado.reglasConfiguradas);
    expect(CASOS_DEPENDENCIAS.filter((caso) => !configuradas.has(caso.regla))).toEqual([]);
  });

  it('cada violación corresponde a un caso esperado (sin falsos positivos)', () => {
    const sinCaso = resultado.violaciones.filter(
      (v) => !CASOS_DEPENDENCIAS.some((caso) => cumple(v, caso)),
    );
    expect(sinCaso).toEqual([]);
  });
});
