import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { estados, limpio, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Rangos, tipos y textos hostiles contra el calendario y la habitación elegida (#85): siempre 4xx, nunca un 500. */
const { hotelA, origen } = inject('entorno');
const CALENDARIO = '/api/v1/calendario';
const marca = registroDesde().length;
let personal: Llamar[];
let tipoId: string;
let habitacionId: string;

usarIpsDesde(1024);
beforeAll(async () => {
  await restaurarHoteles();
  const t = await enVenta(await como('dueno'), 1);
  tipoId = t.tipoId;
  habitacionId = t.ids[0]!;
  personal = (await recepcionistas(5)).map((e) => e.llamar);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('GET /calendario', () => {
  it('fechas y noches raras: 400 sin nada interno', async () => {
    const malas = [
      ...['', '2026-02-30', '2026-13-01', '0000-00-00', '0000-01-01', '9999-12-31', '-1', 'hoy'],
      ...['infinity', '-infinity', 'now', '2026-1-1', '26-01-01', `${dia(0)}T00:00:00Z`],
      ...[` ${dia(0)}`, `${dia(0)}\n`, `${dia(0)}\0`, `${dia(0)}'; DROP TABLE estadias;--`],
      ...['٢٠٢٦-٠١-٠١', dia(-32), dia(731), 'x'.repeat(4000)],
    ].map((v) => `desde=${encodeURIComponent(v)}`);
    const noches = ['', '0', '-1', '32', '99', '1e1', '0x5', '1.5', ' 5', '+5', 'NaN', '٥', '5\n'];
    malas.push(...noches.map((v) => `noches=${encodeURIComponent(v)}`));
    let i = 0;
    for (const q of malas) {
      const r = await personal[(i += 1) % 2]!('GET', `${CALENDARIO}?${q}`);
      sinFuga(r, 400, q.slice(0, 60));
    }
  });

  it('parámetros repetidos, anidados o de más: 400; no cambian de sede ni de empresa', async () => {
    for (const q of [
      ...[`desde=${dia(0)}&desde=${dia(1)}`, 'noches=5&noches=31', 'noches[]=5', 'noches[$gt]=1'],
      ...[`sedeId=${hotelA.sedeSinRol}`, `empresaId=${hotelA.empresaId}`, 'huesped=ana'],
      ...['__proto__[noches]=5', 'constructor[prototype][x]=1', 'desde=%E0%A4%A'],
    ])
      sinFuga(await personal[2]!('GET', `${CALENDARIO}?${q}`), 400, q);
  });

  it('en los bordes sirve, y con otro método no existe', async () => {
    for (const q of [`desde=${dia(-31)}&noches=31`, `desde=${dia(730)}&noches=31`, 'noches=01'])
      limpio(await personal[2]!('GET', `${CALENDARIO}?${q}`), 200, q);
    for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE'])
      sinFuga(await personal[2]!(metodo, CALENDARIO, {}), 404, metodo);
  });

  it('otro origen no lo lee y la respuesta no se guarda', async () => {
    const r = await pedir('GET', CALENDARIO, {
      cabeceras: { ...deLaApp(), Origin: 'https://malo.test' },
      desde: ipNueva(),
    });
    expect(r.cabeceras['access-control-allow-origin']).not.toBe('https://malo.test');
    expect(r.cabeceras['access-control-allow-origin']).not.toBe('*');
    const buena = await pedir('GET', CALENDARIO, {
      cabeceras: { Origin: origen },
      desde: ipNueva(),
    });
    expect(buena.cabeceras['access-control-allow-origin']).toBe(origen);
  });

  it('70 a la vez desde una cuenta: 60 y 10 rechazadas, sin gastar el cupo de otra', async () => {
    const rs = await Promise.all(
      Array.from({ length: 70 }, () => personal[3]!('GET', `${CALENDARIO}?noches=31`)),
    );
    expect(estados(rs)).toEqual({ 200: 60, 429: 10 });
    limpio(await personal[4]!('GET', CALENDARIO), 200, 'otra cuenta');
  });
});

describe('POST /reservas con habitacionId', () => {
  it('tipos cambiados e identificadores rotos: 400 y no se vende', () =>
    sinVender(async () => {
      const malos = [
        ...['', 'x', '101', `${habitacionId} `, `${habitacionId}\0`, `{${habitacionId}}`],
        ...[habitacionId.replaceAll('-', ''), `${habitacionId}' OR '1'='1`],
        ...[0, 1, true, false, [], [habitacionId], {}, { id: habitacionId }, { $ne: null }],
      ];
      let i = 0;
      for (const malo of malos) {
        const r = await reservar(personal[(i += 1) % 2]!, pedido(tipoId, { habitacionId: malo }));
        sinFuga(r, 400, JSON.stringify(malo));
      }
    }));

  it('campos de más o contaminar el prototipo: 400 y no se vende', () =>
    sinVender(async () => {
      for (const extra of [
        { habitacion_id: habitacionId },
        { habitacionId, sedeId: hotelA.sedeSinRol },
        { habitacionId, empresaId: hotelA.empresaId },
        { habitacionId, estado: 'confirmada' },
      ])
        sinFuga(await reservar(personal[2]!, pedido(tipoId, extra)), 400, JSON.stringify(extra));
      const conProto = JSON.stringify(pedido(tipoId)).replace(
        '{',
        `{"__proto__":{"habitacionId":"${habitacionId}"},`,
      );
      const r = await reservar(personal[2]!, JSON.parse(conProto));
      sinFuga(r, 400, '__proto__');
    }));

  it('en mayúsculas es la misma: se vende una vez y la segunda choca', async () => {
    const elegida = { habitacionId: habitacionId.toUpperCase() };
    await vendida(personal[4]!, tipoId, elegida);
    sinFuga(await reservar(personal[4]!, pedido(tipoId, { habitacionId })), 409, 'ya vendida');
  });
});

it('nada de lo anterior dejó un error del servidor en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
