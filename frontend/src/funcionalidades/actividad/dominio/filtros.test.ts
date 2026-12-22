import { describe, expect, it } from 'vitest';

import { aConsulta, conPeriodo, errorDeFechas, leerFiltros } from './filtros';
import { hoyEnColombia } from './por-dia';

const HOY = hoyEnColombia(new Date('2026-12-22T15:00:00Z'));

describe('filtros de la actividad', () => {
  it('sin nada en la dirección pide los últimos 7 días', () => {
    expect(aConsulta(leerFiltros({}), HOY)).toEqual({ desde: '2026-12-16', hasta: '2026-12-22' });
  });

  it('ignora lo que no entiende de la dirección', () => {
    expect(
      leerFiltros({ periodo: 'siglo', tipo: ['precios'], persona: 'x'.repeat(40), desde: 1 }),
    ).toEqual({});
    expect(leerFiltros({ periodo: 'semana', desde: '2026-01-01' })).toEqual({});
  });

  it('pasa la persona y el tipo a la API', () => {
    expect(aConsulta({ periodo: 'hoy', persona: 'p1', tipo: 'precios' }, HOY)).toEqual({
      desde: '2026-12-22',
      hasta: '2026-12-22',
      miembroId: 'p1',
      grupo: 'precios',
    });
  });

  it('al elegir fechas parte de las que se veían', () => {
    expect(conPeriodo({ periodo: 'mes', tipo: 'hotel' }, 'elegir', HOY)).toEqual({
      periodo: 'elegir',
      tipo: 'hotel',
      desde: '2026-11-23',
      hasta: '2026-12-22',
    });
    expect(
      conPeriodo({ periodo: 'elegir', desde: '2026-01-01', hasta: '2026-01-02' }, 'semana', HOY),
    ).toEqual({});
  });

  it.each([
    ['2026-12-01', '2026-11-30', 'La fecha final debe ser igual o posterior a la inicial.'],
    ['2026-09-21', '2026-12-22', 'Elige hasta 92 días.'],
    ['2026-09-22', '2026-12-22', undefined],
    ['', '2026-12-22', 'Elige las dos fechas.'],
    ['2026-02-30', '2026-12-22', 'Elige las dos fechas.'],
  ])('de %s a %s: %s', (desde, hasta, esperado) => {
    const filtros = { periodo: 'elegir', desde, hasta } as const;
    expect(errorDeFechas(filtros)).toBe(esperado);
    expect(aConsulta(filtros, HOY) === null).toBe(esperado !== undefined);
  });
});
