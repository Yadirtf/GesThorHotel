import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import type { Sesion } from './apoyo-dispositivos';
import {
  BORRADOR,
  CONSOLA,
  dejarBorrador,
  enviar,
  OFERTA,
  operador,
  plan,
  publica,
  publicar,
  quitarOperadores,
} from './apoyo-oferta';
import { cookieSesion, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Lo que ve cualquiera (#219): solo lo publicado, nunca el borrador, y una caché que no guarda de más. */
const { hotelB, origen } = inject('entorno');
const SECRETO = `Secreto ${randomUUID().slice(0, 8)}`;
const GUARDABLE = /public|max-age=[1-9]/;
let op: Sesion;
let publicado: number;
/** Lo primero que respondió: en una base recién creada nadie ha publicado. */
let sinPublicar: Respuesta;

usarIpsDesde(48);
beforeAll(async () => {
  await quitarOperadores();
  sinPublicar = await publica();
  op = await operador(hotelB);
  const r = await publicar(op.token, await dejarBorrador(op.token));
  expect(r.estado, r.texto).toBe(200);
  publicado = r.json?.numero as number;
  await dejarBorrador(op.token, [plan({ nombre: SECRETO, precioHabitacion: '7777' })]);
});
afterAll(quitarOperadores);

describe('el borrador no se filtra', () => {
  it('ni pidiéndolo por consulta, ruta, cabecera, método o con el token de la operadora', async () => {
    for (const ruta of [
      OFERTA,
      `${OFERTA}?numero=0`,
      `${OFERTA}?numero=0&borrador=true&revision=1`,
      `${OFERTA}/`,
      `${OFERTA}/0`,
      `${OFERTA}/borrador`,
      `${OFERTA}/publicaciones`,
      `${OFERTA}/../consola/oferta`,
      `${OFERTA}%2f..%2fconsola%2foferta`,
      `/api/v1/consola/oferta/`,
      `/api/V1/CONSOLA/OFERTA`,
      `/api/v1//consola/oferta`,
      BORRADOR,
    ])
      for (const cabeceras of <Record<string, string>[]>[
        {},
        { 'X-HTTP-Method-Override': 'PUT', 'X-Original-URL': CONSOLA, 'X-Rewrite-URL': CONSOLA },
      ]) {
        const r = await publica(ruta, cabeceras);
        expect([200, 401, 404], `${ruta}: ${r.texto}`).toContain(r.estado);
        expect(r.texto, ruta).not.toMatch(/Secreto|7777|revision|borrador/);
      }
    const conToken = await enviar(op.token, 'GET', OFERTA);
    expect(conToken.json).toMatchObject({ numero: publicado });
    expect(conToken.texto).not.toMatch(/Secreto|7777|revision/);
    expect((await enviar(op.token, 'GET', CONSOLA)).texto).toContain(SECRETO);
  });

  it('ninguna ruta GET sin sesión del contrato lo nombra', async () => {
    const { paths } = JSON.parse(readFileSync('openapi.json', 'utf8')) as {
      paths: Record<string, Record<string, { security?: unknown }>>;
    };
    let probadas = 0;
    for (const [ruta, metodos] of Object.entries(paths)) {
      if (!metodos['get'] || metodos['get'].security !== undefined) continue;
      probadas += 1;
      const r = await publica(ruta.replace(/\{\w+\}/g, '0'));
      expect(r.estado, ruta).toBeLessThan(500);
      expect(r.texto, ruta).not.toMatch(/Secreto|7777/);
    }
    expect(probadas).toBeGreaterThan(1);
  });

  it('lo publicado no dice quién publicó ni cuántas veces se editó', async () => {
    const { json } = await publica();
    expect(Object.keys(json!).sort()).toEqual(['numero', 'planes', 'publicadaEn', 'sueltos']);
  });
});

describe('la caché', () => {
  it('la pública dura un minuto y no lleva cookies; la consola no se guarda', async () => {
    const r = await publica();
    expect(r.cabeceras['cache-control']).toBe('public, max-age=60');
    expect(cookieSesion(r)).toBeUndefined();
    expect(r.cabeceras['set-cookie']).toBeUndefined();
    const consola = await enviar(op.token, 'GET', CONSOLA);
    expect(consola.cabeceras['cache-control']).toBe('no-store');
  });

  it('una respuesta guardada para un origen no sirve con el permiso CORS de otro', async () => {
    const propia = await publica(OFERTA, { Origin: origen });
    expect(propia.cabeceras['access-control-allow-origin']).toBe(origen);
    expect(propia.cabeceras['vary']).toMatch(/origin/i);
    const ajena = await publica(OFERTA, { Origin: 'https://malo.test' });
    expect(ajena.cabeceras['access-control-allow-origin']).not.toBe('https://malo.test');
    expect(ajena.cabeceras['access-control-allow-origin']).not.toBe('*');
    expect(ajena.cabeceras['vary']).toMatch(/origin/i);
  });

  it('«todavía no hay precios» no se guarda: al publicar se ve en seguida', () => {
    expect([200, 404]).toContain(sinPublicar.estado);
    if (sinPublicar.estado === 200) return;
    expect(sinPublicar.json).toMatchObject({ codigo: 'oferta.sin_publicar' });
    expect(sinPublicar.texto).not.toMatch(/Esencial|6000/);
    expect(sinPublicar.cabeceras['cache-control'] ?? '').not.toMatch(GUARDABLE);
  });

  it('un tropiezo de la base (5xx) no se queda un minuto en la caché de todos', async () => {
    const admin = conectarBasePrueba();
    const cliente = await admin.pool.connect();
    let r: Respuesta;
    try {
      await cliente.query('BEGIN');
      await cliente.query('LOCK TABLE plataforma.ofertas IN ACCESS EXCLUSIVE MODE');
      r = await publica();
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
      await admin.pool.end();
    }
    expect(r.estado, r.texto).toBeGreaterThanOrEqual(500);
    expect(r.cabeceras['cache-control'] ?? '').not.toMatch(GUARDABLE);
  });

  it('el 429 del limitador y una ruta que no existe tampoco se guardan', async () => {
    const desde = 254;
    const rs = await Promise.all(
      Array.from({ length: 160 }, () => pedir('GET', OFERTA, { desde })),
    );
    const frenadas = rs.filter((r) => r.estado !== 200);
    expect(new Set(frenadas.map((r) => r.estado))).toEqual(new Set([429]));
    for (const r of [...frenadas, await publica(`${OFERTA}/0`)])
      expect(r.cabeceras['cache-control'] ?? '').not.toMatch(GUARDABLE);
  });

  it('al publicar, la API responde lo nuevo en seguida; no hay copia vieja en el servidor', async () => {
    const { json } = await enviar(op.token, 'GET', CONSOLA);
    const { revision } = json!['borrador'] as { revision: number };
    expect((await publicar(op.token, revision)).json).toEqual({ numero: publicado + 1 });
    const r = await publica();
    expect(r.json).toMatchObject({ numero: publicado + 1, planes: [{ nombre: SECRETO }] });
  });
});
