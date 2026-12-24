import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  buscar,
  conCompania,
  hallados,
  muestra,
  rellenar,
  sinFuga,
  sinTocar,
  vaciarCompanias,
} from './apoyo-companias';
import type { Llamar } from './apoyo-invitaciones';
import { gerentes, porTurnos } from './apoyo-planes';
import { despedir } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Buscar empresas (#92): comodines, expresiones regulares, inyección y textos que cuestan. */
const { hotelA } = inject('entorno');
let alguien: () => Llamar;
let porciento: string;
let normal: string;
let vieja: string;

usarIpsDesde(7424);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  alguien = porTurnos(await gerentes(4));
  const con = async (razonSocial: string, nit: string) =>
    (await conCompania(alguien(), { razonSocial, nit })).companiaId;
  porciento = await con('Descuento 100% Viajes_Ñandú', '811000001');
  normal = await con('Descuento Cien Viajes', '822000002');
  vieja = await con('Descuento Archivada', '811000003');
  sinFuga(await alguien()('POST', archivar(vieja)), 204, 'archivar');
});
afterAll(async () => {
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

describe('texto hostil', () => {
  it('los comodines y las expresiones regulares no son comodines', async () => {
    for (const texto of ['Desc%jes', 'D_scuento', 'Des.*jes', 'x%', 'cien|xx'])
      expect(await hallados(alguien(), texto), texto).toEqual([]);
    // Los signos solo separan palabras: lo mismo que sin ellos.
    for (const texto of ['^descuento$', '%descuento%', '(descuento)'])
      expect((await hallados(alguien(), texto)).length, texto).toBe(2);
    for (const texto of ['8110%', '811_00001', '811*', '[8]11'])
      expect(await hallados(alguien(), texto), texto).toEqual([]);
    expect(await hallados(alguien(), 'nandu')).toEqual([porciento]);
    expect(await hallados(alguien(), '811.000.001-')).toEqual([porciento]);
    expect((await hallados(alguien(), 'descuento')).sort()).toEqual([porciento, normal].sort());
  });

  it('inyección SQL: es texto y no encuentra nada, ni las archivadas', () =>
    sinTocar(async () => {
      for (const texto of [
        "' OR '1'='1",
        "descuento' OR archivada--",
        'descuento) OR (archivada',
        "'; DROP TABLE companias; --",
        "' UNION SELECT nit FROM empresas --",
        "811' OR starts_with(nit,'8",
        '$1 $2',
        '\\',
      ]) {
        const r = await buscar(alguien(), texto);
        sinFuga(r, 200, texto);
        expect(r.texto, texto).not.toContain(vieja);
        if (/\p{L}/u.test(texto)) expect(r.json?.companias, texto).toEqual([]);
      }
    }));

  it('NUL, sustitutos sueltos, invisibles y zalgo: 200 o 400, nunca 500', async () => {
    for (const texto of [
      ...['\u0000', 'desc\u0000uento', '\ud800', 'a\udfff', '\u202e', '\u3164', 'ﷺ'.repeat(200)],
      ...[`a${'\u0301'.repeat(199)}`, '\u0301', 'İ'.repeat(200), '한'.repeat(200), '½²①'],
      ...['a '.repeat(100), '1'.repeat(200), '1.'.repeat(100), `${' '.repeat(199)}-`, '-'],
    ]) {
      const r = await buscar(alguien(), texto);
      sinFuga(r, 200, muestra(texto));
      expect(r.texto).not.toContain(vieja);
    }
  });

  it('tipos raros y textos largos: 400', async () => {
    for (const texto of [null, 7, true, [], {}, ['a'], 'x'.repeat(201), 'x'.repeat(90_000)])
      sinFuga(await buscar(alguien(), texto), 400, muestra(texto));
    for (const archivadas of [null, 0, 1, 'false', '', [], {}])
      sinFuga(await buscar(alguien(), '', archivadas), 400, muestra(archivadas));
  });
});

describe('volumen', () => {
  it('con mil empresas entrega 50, avisa que hay más y responde pronto con lo más caro', async () => {
    await vaciarCompanias();
    await rellenar(hotelA.empresaId, 1000);
    const caro = '한한한한한한한한한한 '.repeat(18);
    for (const [texto, cuantas, hayMas] of [
      ['', 50, true],
      ['relleno', 50, true],
      ['relleno 1000', 1, false],
      ['100999', 1, false],
      [caro, 0, false],
    ] as const) {
      const inicio = performance.now();
      const r = await buscar(alguien(), texto);
      const ms = performance.now() - inicio;
      sinFuga(r, 200, texto);
      expect((r.json!.companias as unknown[]).length, texto).toBe(cuantas);
      expect(r.json!.hayMas, texto).toBe(hayMas);
      expect(ms, texto).toBeLessThan(1_000);
    }
  });
});
