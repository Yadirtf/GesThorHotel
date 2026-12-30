import { Dinero, type Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { diasDe, leerPeriodo, tramoDe } from '../../../src/compartido/dominio/periodo-de-informe';
import { conIndicadores, sumar } from '../../../src/modulos/informes/dominio/indicadores';
import { informeDeOcupacion, type Lecturas } from '../../../src/modulos/informes/dominio/ocupacion';

const f = (texto: string) => texto as Fecha;
const venta = (vendidas: number, pesos: bigint, sinLlegada = 0) => ({
  ...{ vendidas, sinLlegada },
  ingreso: Dinero.dePesos(pesos),
});
const lecturas = (cambios: Partial<Lecturas> = {}): Lecturas => ({
  vendidas: new Map(),
  primeraVendida: null,
  cerrados: new Map(),
  primerCierre: null,
  activasHoy: 10,
  ...cambios,
});
const NOCHE = f('2027-01-05');
const informe = (cambios: Partial<Lecturas>, desde = '2027-01-01', hasta = '2027-01-07') =>
  informeDeOcupacion({ desde: f(desde), hasta: f(hasta) }, NOCHE, lecturas(cambios));

describe('el periodo', () => {
  const codigo = (desde: string, hasta: string, maximo: 'anio' | 'mes' = 'anio') => {
    const leido = leerPeriodo({ desde, hasta }, maximo);
    return leido.ok ? 'ok' : leido.error.codigo;
  };
  it('un año con los dos días incluidos, también bisiesto', () => {
    expect(codigo('2027-01-01', '2027-12-31')).toBe('ok');
    expect(codigo('2028-01-01', '2028-12-31')).toBe('ok');
    expect(codigo('2027-01-01', '2028-01-02')).toBe('informes.periodo_largo');
    expect(diasDe({ desde: f('2028-02-28'), hasta: f('2028-03-01') })).toHaveLength(3);
    expect(diasDe({ desde: NOCHE, hasta: NOCHE })).toEqual([NOCHE]);
  });
  it('la caja se mira de a 31 días, y su día empieza a las 5:00 en Colombia', () => {
    expect(codigo('2027-01-01', '2027-01-31', 'mes')).toBe('ok');
    expect(codigo('2027-01-01', '2027-02-01', 'mes')).toBe('informes.periodo_largo');
    expect(tramoDe({ desde: f('2027-01-31'), hasta: f('2027-01-31') })).toEqual({
      inicio: new Date('2027-01-31T10:00:00.000Z'),
      fin: new Date('2027-02-01T10:00:00.000Z'),
    });
  });
  it('fechas al revés, imposibles o fuera de lo que guarda la base', () => {
    for (const [desde, hasta] of [
      ['2027-01-02', '2027-01-01'],
      ['2027-02-29', '2027-03-01'],
      ['2019-12-31', '2020-01-01'],
      ['2100-12-31', '2101-01-01'],
      ['hoy', '2027-01-01'],
    ] as const)
      expect(codigo(desde, hasta), desde).toBe('informes.fechas_invalidas');
  });
});

describe('los indicadores', () => {
  const de = (habitaciones: number, vendidas: number, pesos: bigint) => {
    const i = conIndicadores({ habitaciones, ...venta(vendidas, pesos) });
    return [i.ocupacion, i.adr?.aTexto() ?? null, i.revpar?.aTexto() ?? null];
  };
  it('ocupación con un decimal; ADR y RevPAR en pesos enteros', () => {
    expect(de(12, 10, 1_000_000n)).toEqual(['83.3', '100000.00', '83333.00']);
    expect(de(3, 3, 100_000n)).toEqual(['100.0', '33333.00', '33333.00']);
    expect(de(2000, 1, 100_000n)).toEqual(['0.1', '100000.00', '50.00']);
  });
  it('sin ventas o sin habitaciones no se inventa una cifra', () => {
    expect(de(10, 0, 0n)).toEqual(['0.0', null, '0.00']);
    expect(de(0, 0, 0n)).toEqual([null, null, null]);
  });
  it('del periodo: suma entre suma, no el promedio de los promedios', () => {
    const total = conIndicadores(
      sumar([
        { habitaciones: 10, ...venta(1, 100_000n) },
        { habitaciones: 10, ...venta(9, 1_800_000n) },
      ]),
    );
    expect(total).toMatchObject({ habitaciones: 20, vendidas: 10, ocupacion: '50.0' });
    expect(total.adr?.aTexto()).toBe('190000.00');
    expect(total.revpar?.aTexto()).toBe('95000.00');
  });
});

describe('día por día', () => {
  it('cerrado, sin cerrar, por venir y de antes de usar el sistema', () => {
    const { dias, sinCerrar, cumplido, porVenir } = informe({
      vendidas: new Map([
        [f('2027-01-02'), venta(2, 200_000n, 1)],
        [f('2027-01-03'), venta(4, 400_000n)],
        [f('2027-01-05'), venta(5, 500_000n, 5)],
      ]),
      primeraVendida: f('2027-01-02'),
      cerrados: new Map([[f('2027-01-03'), 8]]),
      primerCierre: f('2027-01-03'),
    });
    expect(dias.map((d) => [d.estado, d.habitaciones])).toEqual([
      ['sin-datos', 0],
      ['sin-cerrar', 10],
      ['cerrado', 8],
      ['sin-cerrar', 10],
      ['por-venir', 10],
      ['por-venir', 10],
      ['por-venir', 10],
    ]);
    expect(sinCerrar).toBe(2);
    expect(cumplido).toMatchObject({ habitaciones: 28, vendidas: 6, sinLlegada: 1 });
    // Quien llega esta noche todavía no debía haber llegado.
    expect(porVenir).toMatchObject({ habitaciones: 30, vendidas: 5, sinLlegada: 0 });
  });

  it('nunca pasa del 100 %: una vendida existió, aunque después la desactiven', () => {
    const { dias } = informe({
      vendidas: new Map([[f('2027-01-02'), venta(12, 1n)]]),
      primeraVendida: f('2027-01-02'),
    });
    expect(dias[1]).toMatchObject({ habitaciones: 12, ocupacion: '100.0' });
  });

  it('una sede sin ventas ni cierres no muestra ceros del pasado', () => {
    const { dias, sinCerrar, cumplido } = informe({});
    expect(dias.slice(0, 4).every((d) => d.estado === 'sin-datos')).toBe(true);
    expect(sinCerrar).toBe(0);
    expect(cumplido).toMatchObject({ ocupacion: null, adr: null, revpar: null });
  });

  it('el primer dato es lo que haya sido antes: una venta o un cierre', () => {
    const [venta2, cierre3] = [f('2027-01-02'), f('2027-01-03')];
    const primero = (cambios: Partial<Lecturas>) =>
      informe(cambios).dias.find((d) => d.estado !== 'sin-datos')?.fecha;
    expect(primero({ primeraVendida: venta2, primerCierre: cierre3 })).toBe(venta2);
    expect(primero({ primeraVendida: cierre3, primerCierre: venta2 })).toBe(venta2);
    expect(primero({ primerCierre: cierre3 })).toBe(cierre3);
  });
});
