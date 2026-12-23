import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  CONSOLA,
  contar,
  fotoConversion,
  FUGA_CONVERSION,
  leer,
  NOMBRES,
  PASOS,
  redNueva,
  usarRedesDesde,
  vaciar,
  veces,
} from './apoyo-conversion';
import { consultar, limpio, registroDesde } from './apoyo-habitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { conCookie, pedir, usarIpsDesde } from './cliente';

/** La ruta que cualquiera puede llamar (#83): cuerpos raros, datos personales, CORS y CSRF. */
const { hotelA, origen } = inject('entorno');
const BUENO = '{"paso":"armador-abierto"}';
let marca: number;

usarIpsDesde(147);
usarRedesDesde(84);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
});
beforeEach(vaciar);
afterAll(async () => {
  await quitarOperadores();
  await vaciar();
});

const crudo = (texto: string, cabeceras: Record<string, string> = {}) =>
  pedir('POST', PASOS, { crudo: texto, cabeceras, desde: redNueva() });

describe('cuerpos raros', () => {
  it('tipos cambiados, campos de más, __proto__ y JSON roto: 400 limpio y nada contado', async () => {
    for (const texto of [
      '',
      'null',
      '[]',
      '{}',
      '"armador-abierto"',
      '[{"paso":"armador-abierto"}]',
      '{"paso":null}',
      '{"paso":0}',
      '{"paso":["armador-abierto"]}',
      '{"paso":{"$ne":""}}',
      '{"paso":"Armador-Abierto"}',
      '{"paso":" armador-abierto"}',
      '{"paso":"armador-abierto\\u0000"}',
      '{"paso":"armador\\u2010abierto"}',
      '{"paso":"\\ud800"}',
      '{"paso":"toString"}',
      '{"paso":"__proto__"}',
      `{"paso":"armador-abierto'); DROP TABLE plataforma.conversion_diaria;--"}`,
      '{"paso":"armador-abierto","veces":1000}',
      '{"paso":"armador-abierto","dia":"2020-01-01"}',
      '{"paso":"armador-abierto","empresaId":"x","rol":"dueno"}',
      '{"__proto__":{"paso":"armador-abierto"}}',
      '{"__proto__":{"x":1},"paso":"armador-abierto"}',
      '{"paso":"armador-abierto","constructor":{"prototype":{"x":1}}}',
      BUENO.slice(0, -1),
      `${BUENO}${BUENO}`,
      '['.repeat(40_000),
    ]) {
      const r = await crudo(texto);
      limpio(r, 400, texto.slice(0, 60));
      expect(r.texto, texto.slice(0, 60)).not.toMatch(FUGA_CONVERSION);
      expect(r.texto.length).toBeLessThan(2_000);
    }
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
    expect(await fotoConversion()).toEqual([]);
  });

  it('enorme, comprimido o con otro tipo: 4xx, nunca un 500', async () => {
    for (const [texto, cabeceras] of [
      [`{"paso":"${'x'.repeat(3_000_000)}"}`, {}],
      [BUENO, { 'Content-Encoding': 'gzip' }],
      [BUENO, { 'Content-Encoding': 'inventado' }],
      [BUENO, { 'Content-Type': 'text/plain' }],
      [BUENO, { 'Content-Type': 'application/json; charset=inventado' }],
      ['paso=armador-abierto', { 'Content-Type': 'application/x-www-form-urlencoded' }],
    ] as [string, Record<string, string>][]) {
      const r = await crudo(texto, cabeceras);
      expect([400, 413, 415], `${JSON.stringify(cabeceras)}: ${r.texto}`).toContain(r.estado);
      expect(r.texto).not.toMatch(FUGA_CONVERSION);
    }
    expect(await fotoConversion()).toEqual([]);
  });

  it('otro método, u otra forma de la ruta, no lee ni borra los conteos', async () => {
    for (const metodo of ['GET', 'PUT', 'PATCH', 'DELETE'])
      for (const ruta of [PASOS, `${PASOS}/armador-abierto`]) {
        const r = await pedir(metodo, ruta, { cuerpo: { paso: NOMBRES[0] }, desde: redNueva() });
        limpio(r, 404, `${metodo} ${ruta}`);
      }
    for (const ruta of ['/api/v1/conversion?dias=7', `${PASOS}/../../consola/conversion?dias=7`]) {
      const r = await pedir('GET', ruta, { desde: redNueva() });
      expect([401, 404], ruta).toContain(r.estado);
    }
  });
});

describe('nada personal', () => {
  it('ni con todo a la mano queda en la base, la respuesta o el registro', async () => {
    const seña = `sena${randomUUID().slice(0, 8)}`;
    const { token, refresh } = await operador(hotelA.administrador);
    const cabeceras = {
      Authorization: `Bearer ${token}`,
      ...conCookie(refresh),
      'User-Agent': `Navegador ${seña}`,
      Referer: `https://app.ataque.test/armar?correo=${seña}@hotel.co`,
      'X-Forwarded-For': '203.0.113.77',
      'X-Request-Id': seña,
    };
    const r = await contar({ paso: 'cuenta-creada' }, redNueva(), cabeceras);
    expect(r.estado).toBe(204);
    expect(r.texto).toBe('');
    expect(r.cabeceras['set-cookie']).toBeUndefined();
    const malo = await contar({ paso: `${seña}@hotel.co`, [seña]: 1 }, redNueva());
    limpio(malo, 400, 'correo en el paso');
    expect(malo.texto).not.toContain(seña);
    expect(await fotoConversion()).toEqual([
      {
        dia: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) as string,
        paso: 'cuenta-creada',
        veces: 1,
      },
    ]);
    const [{ n }] = (await consultar<{ n: number }>(
      `SELECT count(*)::int AS n FROM plataforma.outbox WHERE carga::text LIKE $1 OR tipo ILIKE '%conversion%'`,
      [`%${seña}%`],
    )) as [{ n: number }];
    expect(n).toBe(0);
    expect((await leer(token)).texto).not.toContain(seña);
    expect(registroDesde(marca)).not.toContain(seña);
    await quitarOperadores();
  });
});

describe('CORS y CSRF', () => {
  it('otro sitio no obtiene permiso, ni para contar ni para leer', async () => {
    for (const ruta of [PASOS, `${CONSOLA}?dias=7`])
      for (const Origin of [
        'https://malo.test',
        'null',
        `${origen}.malo.test`,
        'http://app.ataque.test',
      ]) {
        const previo = await pedir('OPTIONS', ruta, {
          cabeceras: { Origin, 'Access-Control-Request-Method': 'POST' },
          desde: redNueva(),
        });
        expect(previo.cabeceras['access-control-allow-origin'], Origin).toBeUndefined();
      }
    const propio = await contar(undefined, redNueva(), { Origin: origen });
    expect(propio.cabeceras['access-control-allow-origin']).toBe(origen);
  });

  it('un formulario de otro sitio no suma: el tipo que no exige permiso previo se rechaza', async () => {
    for (const tipo of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data'])
      expect(
        (await crudo(BUENO, { 'Content-Type': tipo, Origin: 'https://malo.test' })).estado,
      ).toBe(400);
    expect(await veces('armador-abierto')).toBe(0);
  });

  it('la cookie de la operadora sola no lee desde otro sitio', async () => {
    const { refresh } = await operador(hotelA.administrador);
    const r = await leer(null, '?dias=7', { ...conCookie(refresh), Origin: 'https://malo.test' });
    limpio(r, 401, 'solo cookie');
    await quitarOperadores();
  });

  it('nada de esto dejó un error interno en el registro', () => {
    expect(registroDesde(marca)).not.toMatch(FUGA_CONVERSION);
  });
});
