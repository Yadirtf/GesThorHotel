import type { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { calcularEstadia } from '../../../src/modulos/tarifas/dominio/calcular-estadia';
import {
  aplicarCambios,
  cambiosDePrecio,
  leerPrecios,
  olvidaPersonas,
  type PrecioPedido,
} from '../../../src/modulos/tarifas/dominio/politica-precios';
import { precioPara } from '../../../src/modulos/tarifas/dominio/precio-por-personas';
import type { PorPersonas, Tarifario } from '../../../src/modulos/tarifas/dominio/tarifario';
import { fecha, precio, segun, uuid } from './tarifas-en-memoria';

const miles = (d: Dinero) => Number(d.centavos / 100_000n);

describe('precio según las personas', () => {
  it.each<[string, bigint, PorPersonas | null, number[]]>([
    // 1, 2, 3, 4 y 20 personas.
    ['fijo', 120_000n, null, [120, 120, 120, 120, 120]],
    ['una y pareja', 120_000n, segun(90_000n), [90, 120, 120, 120, 120]],
    ['pareja y adicional', 120_000n, segun(null, 2, 40_000n), [120, 120, 160, 200, 840]],
    ['una, pareja y adicional', 120_000n, segun(90_000n, 2, 40_000n), [90, 120, 160, 200, 840]],
    ['familiar hasta 4', 250_000n, segun(null, 4, 50_000n), [250, 250, 250, 250, 1050]],
    ['por persona', 50_000n, segun(null, 1, 50_000n), [50, 100, 150, 200, 1000]],
  ])('%s', (_, pesos, porPersonas, esperado) => {
    const p = precio(1, pesos, porPersonas);
    expect([1, 2, 3, 4, 20].map((n) => miles(precioPara(n, p)))).toEqual(esperado);
  });
});

const leer = (cambios: Partial<PrecioPedido>) => {
  const r = leerPrecios([{ tipoId: uuid(1), precio: '120000', ...cambios }]);
  return r.ok ? 'ok' : `${r.error.codigo} ${r.error.campos?.join()}`;
};
const extra = (incluidas: number, monto = '40000') => ({ incluidas, precio: monto });

describe('leer el precio por personas', () => {
  it('acepta fijo, una sola, adicional o ambos', () => {
    expect(leer({})).toBe('ok');
    expect(leer({ porPersonas: null })).toBe('ok');
    expect(leer({ porPersonas: { una: '119999', adicional: null } })).toBe('ok');
    expect(leer({ porPersonas: { una: null, adicional: extra(1) } })).toBe('ok');
    expect(leer({ porPersonas: { una: '90000', adicional: extra(19) } })).toBe('ok');
  });

  it('dice qué está mal y en qué campo', () => {
    const una = '0.porPersonas.una';
    const casos: readonly [Partial<PrecioPedido>, string][] = [
      [{ porPersonas: { una: '120000', adicional: null } }, `tarifa.una_no_menor ${una}`],
      [{ porPersonas: { una: '90', adicional: null } }, `tarifa.precio_invalido ${una}`],
      [{ porPersonas: { una: '90000', adicional: extra(1) } }, `tarifa.una_repetida ${una}`],
      [
        { porPersonas: { una: null, adicional: extra(2, '40000.5') } },
        'tarifa.precio_invalido 0.porPersonas.adicional.precio',
      ],
      [{ porPersonas: { una: null, adicional: null } }, 'tarifa.personas_vacias 0.porPersonas'],
      [
        { precio: null, porPersonas: { una: '90000', adicional: null } },
        'tarifa.precio_invalido 0.precio',
      ],
      [
        { precio: '5', porPersonas: { una: '9', adicional: extra(2, '4') } },
        'tarifa.precio_invalido 0.precio,0.porPersonas.una,0.porPersonas.adicional.precio',
      ],
    ];
    for (const [cambios, esperado] of casos) expect(leer(cambios)).toBe(esperado);
    for (const n of [0, -1, 20, 1.5, Number.NaN, Infinity]) {
      expect(leer({ porPersonas: { una: null, adicional: extra(n) } }), `${n}`).toBe(
        'tarifa.incluidas_invalidas 0.porPersonas.adicional.incluidas',
      );
    }
  });

  it('un cambio solo en lo de una persona también es un cambio, y volver a fijo lo quita', () => {
    const actual = [precio(1, 120_000n, segun(90_000n, 2, 40_000n))];
    const pedir = (porPersonas: PrecioPedido['porPersonas']) => {
      const r = leerPrecios([{ tipoId: uuid(1), precio: '120000', porPersonas }]);
      if (!r.ok) throw new Error(r.error.codigo);
      return cambiosDePrecio(r.valor, actual);
    };
    expect(pedir({ una: '90000', adicional: extra(2) })).toEqual([]);
    expect(pedir({ una: '80000', adicional: extra(2) })).toHaveLength(1);
    expect(pedir({ una: '90000', adicional: extra(3) })).toHaveLength(1);
    expect(pedir({ una: '90000', adicional: extra(2, '45000') })).toHaveLength(1);
    expect(aplicarCambios(actual, pedir(null))).toEqual([precio(1, 120_000n)]);
  });

  it('una app anterior no vuelve fijo lo que cobra por personas; rige la temporada antes que el normal', () => {
    const r = leerPrecios([{ tipoId: uuid(1), precio: '130000' }]);
    if (!r.ok) throw new Error(r.error.codigo);
    const [fijo, variable] = [[precio(1, 120_000n)], [precio(1, 120_000n, segun(90_000n))]];
    expect(olvidaPersonas(r.valor, variable)).toMatchObject({
      codigo: 'tarifa.cobra_por_personas',
      campos: ['0.precio'],
    });
    expect(olvidaPersonas(r.valor, [], variable)).not.toBeNull();
    expect(olvidaPersonas(r.valor, fijo, variable)).toBeNull();
    expect(olvidaPersonas(r.valor, [], [])).toBeNull();
    const quitar = [{ ...r.valor[0]!, precio: null }];
    expect(olvidaPersonas(quitar, variable)).toBeNull();
  });
});

describe('estadía según las personas', () => {
  const tarifario: Tarifario = {
    base: [precio(1, 120_000n, segun(90_000n, 2, 40_000n))],
    planes: [],
    temporadas: [
      {
        temporadaId: uuid(10),
        nombre: 'Fin de año',
        desde: fecha('2026-12-30'),
        hasta: fecha('2026-12-31'),
        estanciaMinima: null,
        precios: [precio(1, 200_000n)],
      },
    ],
  };
  const estadia = (personas: number, capacidad = 4) =>
    calcularEstadia(
      {
        tipoId: uuid(1),
        personas,
        capacidad,
        entrada: fecha('2026-12-29'),
        salida: fecha('2027-01-02'),
      },
      tarifario,
    );

  it('cada noche usa la regla de su temporada, sin mezclarlas', () => {
    const noches = (n: number) => {
      const r = estadia(n);
      return r.ok ? r.valor.noches.map((x) => miles(x.precio)) : r.error.codigo;
    };
    expect(noches(1)).toEqual([90, 200, 200, 90]);
    expect(noches(2)).toEqual([120, 200, 200, 120]);
    expect(noches(4)).toEqual([200, 200, 200, 200]);
  });

  it('no cobra por más personas de las que caben ni por ninguna', () => {
    expect(estadia(5)).toMatchObject({
      error: {
        codigo: 'estadia.no_caben',
        mensaje: expect.stringContaining('4 personas') as string,
      },
    });
    expect(estadia(2, 1)).toMatchObject({
      error: { mensaje: expect.stringContaining('una persona') as string },
    });
    for (const n of [0, -1, 1.5, Number.NaN]) {
      expect(estadia(n), `${n}`).toMatchObject({ error: { codigo: 'estadia.personas_invalidas' } });
    }
    for (const n of [0, Number.NaN, 2.5]) expect(() => estadia(1, n)).toThrow(RangeError);
  });
});
