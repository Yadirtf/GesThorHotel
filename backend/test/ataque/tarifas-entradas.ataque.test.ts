import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Llamar } from './apoyo-invitaciones';
import { como, restaurarHoteles } from './apoyo-sedes';
import {
  conPrecios,
  libre,
  type Peticion,
  precios,
  rechazados,
  sembrarTarifa,
  sinFuga,
  type TarifaSembrada,
  TARIFAS,
  TEMPORADAS,
} from './apoyo-tarifas';
import { usarIpsDesde } from './cliente';

/** Montos, fechas, textos y cuerpos hostiles en tarifas (#71): 400 limpio, nada escrito y nunca un 500. */
const letra = (...puntos: number[]) => String.fromCodePoint(...puntos);
let llamar: Llamar;
let mia: TarifaSembrada;

usarIpsDesde(220);
beforeAll(async () => {
  await restaurarHoteles();
  llamar = await como('administrador');
  mia = await sembrarTarifa(llamar);
});
afterAll(restaurarHoteles);

const laMia = () => `${TEMPORADAS}/${mia.temporadaId}`;
describe('tarifas: montos', () => {
  it('número, exponente, NaN, negativo, centavos, fuera de límites, unicode o enorme: 400', async () => {
    const textos = [
      ...['', ' ', '0', '-0', '999', '999.99', '100000000.01', '100000001', '-180000', '+180000'],
      ...['180000.5', '180000,01', '180.000', '180,000', '180.000,00', '$180000', '180 000'],
      ...['1.8e5', '1e5', 'NaN', 'Infinity', '-Infinity', '0x2BF20', '0b11', '180000n', 'null'],
      ...['180000;', "180000'--", '180000::text', '(SELECT 180000)', '1_000_000'],
      letra(0xff11, 0xff18, 0xff10, 0xff10, 0xff10, 0xff10),
      letra(0x661, 0x660, 0x660, 0x660, 0x660, 0x660),
      `180000${letra(0)}`,
      `18${letra(0x200b)}0000`,
      '9'.repeat(16),
      '9'.repeat(20),
      '9'.repeat(21),
      '9'.repeat(60_000),
    ];
    const otros = [180000, 1e21, 0.1, true, [], ['180000'], {}, { centavos: '1' }];
    await rechazados([...textos, ...otros].flatMap((p) => conPrecios(mia, precios(mia.tipoId, p))));
    // null solo quita precios de una temporada que ya existe.
    await rechazados(conPrecios(mia, precios(mia.tipoId, null)));
  });

  it('los límites exactos entran y se leen igual, como texto', async () => {
    for (const [escrito, leido] of [
      ['1000', '1000.00'],
      ['100000000', '100000000.00'],
      ['180000,00', '180000.00'],
    ] as const) {
      const r = await llamar('PATCH', TARIFAS, { precios: precios(mia.tipoId, escrito) });
      sinFuga(r, 200, escrito);
      expect(r.json).toEqual({
        base: [{ tipoId: mia.tipoId, precio: leido, porPersonas: null }],
      });
      expect((await llamar('GET', TARIFAS)).json?.base).toEqual(r.json?.base);
    }
  });
});

describe('tarifas: fechas y nombres', () => {
  it('fechas imposibles, extremas, con hora, al revés o de más de 366 noches: 400', async () => {
    const malas: unknown[] = [
      ...['infinity', '-infinity', 'epoch', 'today', 'now', '0044-03-15 BC', '0001-01-01 BC'],
      ...['2027-02-30', '2027-02-29', '2027-13-01', '2027-00-10', '2027-01-00', '0000-00-00'],
      ...['2019-12-31', '2101-01-01', '9999-12-31', '0000-01-01', '+012027-01', '-2027-1-1'],
      ...['2027-1-1', '27-01-01', '01/02/2027', '20270101', ' 2027-01-1', '2027-01-01T00:00:00Z'],
      ...['', '2027-01-0\n', '2027-01-01\n', `2027-01-0${letra(0xff11)}`, "2027-01-0'"],
      ...[null, 20270101, 1.8e12, [], ['2027-01-01'], {}, true],
    ];
    const pares: Record<string, unknown>[] = [
      ...malas.flatMap((f) => [{ desde: f }, { hasta: f }, { desde: f, hasta: f }]),
      { desde: '2035-01-05', hasta: '2035-01-04' },
      { desde: '2035-01-01', hasta: '2036-01-02' },
      { desde: '2020-01-01', hasta: '2100-12-31' },
    ];
    await rechazados(
      pares.flatMap((p): Peticion[] => [
        ['POST', TEMPORADAS, libre(mia.tipoId, p)],
        ['PATCH', laMia(), p],
      ]),
    );
  });

  it('nombre vacío, con controles, bidi, invisibles, zalgo, largo o de otro tipo: 400', async () => {
    const colados = [0, 7, 0x1b, 0x202e, 0x2066, 0x200b, 0xad, 0xe000, 0x3164];
    const nombres: unknown[] = [
      ...colados.map((p) => `Fin${letra(p)}de año`),
      `Fin${String.fromCharCode(0xd800)}`,
      `Z${letra(0x301).repeat(8)}o`,
      ...['', ' ', 'a', '--', '🎄🎄', 'a'.repeat(61), 'a'.repeat(201), 'a'.repeat(60_000)],
      ...[null, 1, true, [], ['Navidad'], {}],
    ];
    await rechazados(
      nombres.flatMap((nombre): Peticion[] => [
        ['POST', TEMPORADAS, libre(mia.tipoId, { nombre })],
        ['PATCH', laMia(), { nombre }],
      ]),
    );
  });

  it('saltos, NBSP y BOM quedan como un espacio común, no dentro del nombre', async () => {
    for (const p of [0x0a, 0x09, 0xa0, 0x2028, 0xfeff]) {
      const r = await llamar('PATCH', laMia(), { nombre: `Fin${letra(p, p)}de año` });
      expect([r.estado, r.json?.nombre], p.toString(16)).toEqual([200, 'Fin de año']);
    }
  });

  it('HTML y SQL en el nombre se guardan como texto y vuelven iguales, en JSON', async () => {
    for (const nombre of ['<img src=x onerror=alert(1)>', "x'); DROP TABLE temporadas;--"]) {
      const r = await llamar('PATCH', laMia(), { nombre });
      expect([r.estado, r.json?.nombre]).toEqual([200, nombre]);
      expect(r.cabeceras['content-type']).toMatch(/^application\/json/);
      expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
    }
    expect((await llamar('GET', TARIFAS)).estado).toBe(200);
  });
});
