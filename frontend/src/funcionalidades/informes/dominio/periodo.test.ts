import { describe, expect, it } from 'vitest';

import { type Fecha, leerFecha } from '@gesthor/dominio';

import { conPeriodo, diasPedidos, errorDeFechas, type Informe, leerPeriodo } from './periodo';

const dia = (texto: string): Fecha => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error(texto);
  return fecha;
};
const NOCHE = dia('2026-12-30');
const dias = (periodo: string, informe: Informe = 'ocupacion', noche = NOCHE) => {
  const d = diasPedidos(leerPeriodo({ periodo }), noche, informe);
  return d && `${d.desde} ${d.hasta}`;
};

describe('los días de cada periodo', () => {
  it('lo vendido llega a fin de mes y lo recibido hasta hoy', () => {
    expect(dias('mes')).toBe('2026-12-01 2026-12-31');
    expect(dias('mes', 'caja')).toBe('2026-12-01 2026-12-30');
    expect(dias('mes-pasado')).toBe('2026-11-01 2026-11-30');
    expect(dias('proximos')).toBe('2026-12-30 2027-01-28');
    expect(dias('anio')).toBe('2026-01-01 2026-12-31');
    expect(dias('hoy', 'caja')).toBe('2026-12-30 2026-12-30');
    expect(dias('ayer', 'caja')).toBe('2026-12-29 2026-12-29');
    expect(dias('semana', 'caja')).toBe('2026-12-24 2026-12-30');
  });

  it('en enero el mes pasado es del otro año, y febrero acaba cuando debe', () => {
    expect(dias('mes-pasado', 'caja', dia('2027-01-01'))).toBe('2026-12-01 2026-12-31');
    expect(dias('mes', 'ocupacion', dia('2028-02-10'))).toBe('2028-02-01 2028-02-29');
    expect(dias('mes-pasado', 'ocupacion', dia('2027-03-31'))).toBe('2027-02-01 2027-02-28');
  });

  it('uno que ese informe no ofrece, o que no existe, es este mes', () => {
    expect(dias('anio', 'caja')).toBe(dias('mes', 'caja'));
    expect(dias('ayer')).toBe(dias('mes'));
    expect(leerPeriodo({ periodo: 'siglo', desde: 'x', hasta: ['2026-01-01'] })).toEqual({});
    expect(leerPeriodo({ periodo: 'elegir', desde: "2026-01-01'", hasta: '2026-01-05' })).toEqual({
      ...{ periodo: 'elegir', hasta: '2026-01-05' },
    });
  });
});

describe('elegir fechas', () => {
  const error = (desde: string, hasta: string, informe: Informe = 'ocupacion') =>
    errorDeFechas({ periodo: 'elegir', desde, hasta }, informe);

  it('parte de lo que se estaba viendo', () => {
    expect(conPeriodo({ periodo: 'mes-pasado' }, 'elegir', NOCHE, 'caja')).toEqual({
      ...{ periodo: 'elegir', desde: '2026-11-01', hasta: '2026-11-30' },
    });
    expect(conPeriodo({ periodo: 'anio' }, 'mes', NOCHE, 'ocupacion')).toEqual({});
  });

  it.each([
    ['2026-01-01', '2026-01-31', 'caja', undefined],
    ['2026-01-01', '2026-02-01', 'caja', 'Elige hasta 31 días.'],
    ['2028-01-01', '2028-12-31', 'ocupacion', undefined],
    ['2026-01-01', '2027-01-02', 'ocupacion', 'Elige hasta un año.'],
    ['2026-02-30', '2026-03-01', 'ocupacion', 'Elige las dos fechas.'],
    ['2019-12-31', '2020-01-05', 'ocupacion', 'Elige fechas desde el 1 de enero de 2020.'],
    ['2100-12-31', '2101-01-01', 'ocupacion', 'Elige fechas más cercanas.'],
    [
      ...(['2026-01-02', '2026-01-01', 'caja'] as const),
      'La fecha final debe ser igual o posterior a la inicial.',
    ],
  ] as const)('%s a %s en %s', (desde, hasta, informe, esperado) => {
    expect(error(desde, hasta, informe)).toBe(esperado);
    const pedidos = diasPedidos({ periodo: 'elegir', desde, hasta }, NOCHE, informe);
    expect(pedidos === null).toBe(esperado !== undefined);
  });
});
