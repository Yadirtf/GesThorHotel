import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { nitDe, sinFuga } from './apoyo-cortesias';
import { deDispositivo, entrarCon, marcado, sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { nombrar, quitarOperadores } from './apoyo-oferta';
import { abrirConPin, definirPin, limpiarPines, personaConPin, pinNuevo } from './apoyo-pin';
import {
  bitacora,
  conRegalo,
  duena,
  type Duena,
  ficha,
  limpiar,
  operadora,
  retirar,
  retiro,
  vaciar,
} from './apoyo-retirar';
import { restaurarHoteles } from './apoyo-sedes';
import { conCookie, deLaApp, usarIpsDesde } from './cliente';

/** Quién lee la ficha de un cliente y quién retira (#112): solo la operadora, con código y en su equipo. */
const { hotelA, hotelB } = inject('entorno');
const SOLO_OPERADOR = 'consola.solo_operador';
let victima: Duena;
let actor: string;
let vence: string;

usarIpsDesde(59_136);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await quitarOperadores();
  victima = await duena();
  actor = (await operadora()).cuentaId;
  vence = await conRegalo(victima.hotel, actor);
});
afterAll(async () => {
  await limpiar();
  await limpiarPines();
});

/** La misma respuesta para todo: ni el hotel, ni la sede ni la forma del cuerpo cambian nada. */
async function rechazado(token: string | null, estado: number, codigo?: string, extra = {}) {
  const antes = await bitacora(victima.hotel);
  const { empresaId, sedeId } = victima.hotel;
  const suyo = token && hotelA.empresaId;
  const vistas = new Set<string>();
  const rs = [
    ...[empresaId, suyo ?? empresaId, randomUUID(), 'x', '899999068', sedeId, `${empresaId}%00`],
  ].map((id) => ficha(token, id, extra));
  rs.push(
    ...[
      retiro(victima.hotel, vence),
      retiro({ empresaId: randomUUID(), sedeId }, vence),
      retiro({ empresaId, sedeId: randomUUID() }, vence),
      retiro(victima.hotel, '2020-01-01T05:00:00Z'),
      { nada: 1 },
    ].map((cuerpo) => retirar(token, cuerpo, extra)),
  );
  for (const [i, r] of (await Promise.all(rs)).entries()) {
    sinFuga(r, estado, `petición ${i}`);
    if (codigo) expect(r.json?.codigo).toBe(codigo);
    vistas.add(JSON.stringify([r.json?.codigo, r.json?.mensaje, Object.keys(r.json ?? {})]));
  }
  expect([...vistas]).toHaveLength(1);
  expect(await bitacora(victima.hotel)).toEqual(antes);
}

describe('quien no es operador', () => {
  it('sin sesión, con token inventado, sin firma o solo con la cookie: 401', async () => {
    const { token, refresh } = await entrarCon(hotelB);
    const [, cuerpo] = token.split('.');
    const sinFirma = Buffer.from('{"alg":"none"}').toString('base64url');
    for (const malo of [null, 'a.b.c', `${sinFirma}.${cuerpo}.`]) await rechazado(malo, 401);
    await rechazado(null, 401, undefined, { ...conCookie(refresh), ...deLaApp() });
  });

  it('recepción, administrador, dueño y la propia dueña del hotel: el mismo 403, exista o no', async () => {
    const tokens = [victima.token];
    for (const p of [hotelA.recepcion, hotelA.administrador, hotelA])
      tokens.push((await entrarCon(p)).token);
    for (const token of tokens) await rechazado(token, 403, SOLO_OPERADOR);
  });

  it('con PIN, en un equipo compartido o con la contraseña sola: nada', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    // Sin app de códigos la base no deja nombrar a nadie.
    await expect(nombrar(hotelA.recepcion)).rejects.toMatchObject({ code: '23503' });
    // Y a quien la tiene, la API no le deja crear un PIN.
    const { administrador } = hotelA;
    await nombrar(administrador);
    const { token: buena } = await entrarCon(administrador);
    const puesto = await definirPin(buena, pinNuevo(), administrador.contrasena);
    expect(puesto.json, puesto.texto).toMatchObject({ estado: 409, codigo: 'pin.no_disponible' });
    const { token } = await abrirConPin(caja.cookie, await personaConPin());
    await rechazado(token, 403, 'cuenta.requiere_contrasena');
    await nombrar(hotelB);
    const enCaja = await entrarCon(hotelB, deDispositivo(caja.cookie));
    await rechazado(enCaja.token, 403, SOLO_OPERADOR);
  });
});

describe('quien dejó de serlo', () => {
  it('sesión que baja a contraseña, destituida o cerrada: pierde las dos rutas en el acto', async () => {
    const op = await operadora();
    sinFuga(await ficha(op.token, victima.hotel.empresaId), 200, 'control');
    const metodo = (m: string) =>
      consultar('UPDATE plataforma.sesiones SET metodo = $2 WHERE id = $1', [sidDe(op.token), m]);
    await metodo('pwd');
    const r = await ficha(op.token, victima.hotel.empresaId);
    await rechazado(op.token, r.estado);
    expect([401, 403]).toContain(r.estado);
    await metodo('otp');
    await consultar('DELETE FROM plataforma.operadores WHERE cuenta_id = $1', [op.cuentaId]);
    await rechazado(op.token, 403, SOLO_OPERADOR);
  });

  it('destituida con todo en vuelo: cada respuesta es entera o un 403, y lo escrito es de ella', async () => {
    const op = await operadora();
    const enVuelo = Array.from({ length: 24 }, (_, i) =>
      i % 2
        ? ficha(op.token, victima.hotel.empresaId)
        : retirar(op.token, retiro(victima.hotel, vence)),
    ).slice(0, 24);
    await consultar('DELETE FROM plataforma.operadores WHERE cuenta_id = $1', [op.cuentaId]);
    for (const r of await Promise.all(enVuelo)) {
      expect([200, 403, 429], r.texto).toContain(r.estado);
      if (r.estado === 403) expect(r.json?.codigo).toMatch(/solo_operador$/);
    }
    const cortes = (await bitacora(victima.hotel)).filter((f) => f.tipo === 'revocar');
    expect(cortes.length).toBeLessThanOrEqual(1);
    for (const c of cortes) expect(c.actor_id).toBe(op.cuentaId);
    await vaciar(victima.hotel);
    vence = await conRegalo(victima.hotel, actor);
    await rechazado(op.token, 403, SOLO_OPERADOR);
  });
});

it('la ficha no se guarda en caché y trae un solo hotel; el NIT del otro no aparece', async () => {
  const op = await operadora();
  const r = await ficha(op.token, victima.hotel.empresaId);
  sinFuga(r, 200, 'ficha');
  expect(r.cabeceras['cache-control']).toBe('no-store');
  for (const ajeno of [op.hotel.empresaId, op.hotel.sedeId, await nitDe(hotelB), actor])
    expect(r.texto).not.toContain(ajeno);
  const otroOrigen = await ficha(op.token, victima.hotel.empresaId, {
    Origin: 'https://malo.test',
  });
  expect(otroOrigen.cabeceras['access-control-allow-origin']).not.toBe('https://malo.test');
});
