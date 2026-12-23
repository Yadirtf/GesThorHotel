import { generateKeyPairSync, sign } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type OtraApi, otraApi } from './apoyo-api-en-vivo';
import {
  deDispositivo,
  DISPOSITIVOS,
  con,
  entrarCon,
  envejecer,
  type Marcado,
  marcado,
  type Sesion,
  sidDe,
} from './apoyo-dispositivos';
import { personalCon } from './apoyo-estados';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { despedir, type Empleado } from './apoyo-reservas';
import { restaurarHoteles, sedeNueva, como } from './apoyo-sedes';
import { alDecir, suscrita } from './apoyo-tiempo-real';
import { conCookie, deLaApp, entrarComo, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién se suscribe (#85, ADR-0023): la puerta no pasa por las guardas, así que se le prueba todo lo que ellas revisan. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
const b64 = (valor: unknown) => Buffer.from(JSON.stringify(valor)).toString('base64url');
const entrar = (token: string, sedeId = hotelA.sedeId) => alDecir({ token, sedeId });
let ana: Empleado;
let dueno: Sesion;
let otra: OtraApi | undefined;

usarIpsDesde(210);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  ana = await personalCon('recepcion');
  dueno = await entrarCon(hotelA);
});
afterAll(async () => {
  await otra?.apagar();
  await limpiarPines();
  await despedir();
  await restaurarHoteles();
});

describe('token', () => {
  it('alterado, sin firma, de otra llave o basura: 4401 o 4400, nunca «lista»', async () => {
    const [cabecera = '', carga = '', firma = ''] = ana.token.split('.');
    const reclamos = JSON.parse(Buffer.from(carga, 'base64url').toString()) as object;
    const { privateKey } = generateKeyPairSync('ed25519');
    const ajena = sign(null, Buffer.from(`${cabecera}.${carga}`), privateKey).toString('base64url');
    const deB = b64({ ...reclamos, emp: hotelB.empresaId });
    for (const falso of [
      `${b64({ alg: 'none', typ: 'JWT' })}.${carga}.${firma}`,
      `${b64({ alg: 'HS256', typ: 'JWT' })}.${carga}.${firma}`,
      `${cabecera}.${deB}.${firma}`,
      `${cabecera}.${carga}.${ajena}`,
      `${ana.token}x`,
      'a.b.c',
    ])
      expect(await entrar(falso), falso.slice(0, 40)).toBe(4401);
    for (const falso of [`${b64({ alg: 'none' })}.${carga}.`, `Bearer ${ana.token}`, "' OR 1=1"])
      expect(await entrar(falso), falso.slice(0, 40)).toBe(4400);
    expect(await entrar(ana.token)).toBe('lista');
  });

  it('vencido, de otra API y del futuro: 4401', async () => {
    otra = await otraApi();
    const en = { api: otra.url };
    const con = async (minutos: number) => ({
      token: await otra!.firmar(ana, undefined, minutos),
      sedeId: hotelA.sedeId,
    });
    expect(await alDecir(await con(0), en)).toBe('lista');
    expect(await alDecir(await con(24 * 60), en)).toBe(4401);
    expect(await alDecir(await con(0))).toBe(4401);
    expect(await entrar(ana.token)).toBe('lista');
  });

  it('de una sesión cerrada: 4401', async () => {
    const { token, refresh } = await entrarComo('hotelA', undefined, 'recepcion');
    expect(await entrar(token)).toBe('lista');
    const cabeceras = { ...deLaApp(), ...conCookie(refresh) };
    await pedir('POST', '/api/v1/sesion/cerrar', { cabeceras, desde: ipNueva() });
    expect(await entrar(token)).toBe(4401);
  });

  it('con el segundo factor pendiente, el desafío no sirve de token', async () => {
    const { correo, contrasena } = hotelA;
    const r = await pedir('POST', '/api/v1/sesion', {
      cuerpo: { correo, contrasena },
      cabeceras: deLaApp(),
      desde: ipNueva(),
    });
    expect(r.json?.estado).toBe('segundo-factor');
    const desafio = r.json?.desafio as string;
    for (const falso of [desafio, `${desafio}.${desafio}.${desafio}`])
      expect([4400, 4401]).toContain(await entrar(falso));
  });
});

describe('sede', () => {
  it('de otra empresa, sin rol o inexistente: el mismo 4403, sin delatar cuál existe', async () => {
    for (const sede of [hotelB.sedeId, hotelA.sedeSinRol, ana.miembroId])
      expect(await entrar(ana.token, sede), sede).toBe(4403);
    expect(await entrar(dueno.token, hotelB.sedeId)).toBe(4403);
    expect(await entrar(dueno.token, hotelA.sedeSinRol)).toBe('lista');
  });

  it('inactiva: 4403 hasta para la dueña', async () => {
    const llamar = await como('dueno');
    const sede = await sedeNueva(llamar);
    expect(await entrar(dueno.token, sede)).toBe('lista');
    await consultar("UPDATE sedes SET estado = 'inactiva' WHERE id = $1 AND empresa_id = $2", [
      sede,
      hotelA.empresaId,
    ]);
    expect(await entrar(dueno.token, sede)).toBe(4403);
  });

  it('un contador no recibe nada, y quien pierde el rol o la cuenta no vuelve a entrar', async () => {
    expect(await entrar((await personalCon('contador')).token)).toBe(4403);
    const sale = await personalCon('mantenimiento');
    expect(await entrar(sale.token)).toBe('lista');
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [sale.miembroId]);
    expect(await entrar(sale.token)).toBe(4403);
    await consultar("UPDATE miembros SET estado = 'inactivo' WHERE id = $1", [sale.miembroId]);
    expect([4401, 4403]).toContain(await entrar(sale.token));
  });
});

describe('dispositivo compartido', () => {
  let caja: Marcado;
  let luis: Persona;
  beforeAll(async () => {
    caja = await marcado(dueno.token);
    luis = await personaConPin();
  });

  it('con PIN solo en la sede del dispositivo, aunque tenga rol en otra', async () => {
    await consultar(
      "INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')",
      [hotelA.empresaId, luis.miembroId, hotelA.sedeSinRol],
    );
    const { token } = await abrirConPin(caja.cookie, luis);
    expect(await entrar(token)).toBe('lista');
    expect(await entrar(token, hotelA.sedeSinRol)).toBe(4403);
  });

  it('estar conectado no alarga la sesión, y ya vencida por falta de uso no entra', async () => {
    const { token } = await entrarCon(hotelA.recepcion, deDispositivo(caja.cookie));
    await envejecer(token, 14);
    const cliente = await suscrita(token, hotelA.sedeId);
    const [{ hace } = { hace: 0 }] = await consultar<{ hace: number }>(
      'SELECT extract(epoch FROM now() - activa_en)::int AS hace FROM plataforma.sesiones WHERE id = $1',
      [sidDe(token)],
    );
    expect(hace).toBeGreaterThanOrEqual(14 * 60);
    cliente.socket.close();
    await envejecer(token, 16.1);
    expect(await entrar(token)).toBe(4401);
  });

  it('quitar el dispositivo no deja volver a entrar', async () => {
    const { token } = await abrirConPin(caja.cookie, luis);
    expect(await entrar(token)).toBe('lista');
    const r = await con(dueno.token, 'POST', `${DISPOSITIVOS}/${caja.id}/revocar`);
    expect(r.estado, r.texto).toBe(204);
    expect(await entrar(token)).toBe(4401);
  });
});

it('ningún token queda en el registro ni aparece un fallo al autorizar', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toContain(ana.token.slice(-40));
  expect(registro).not.toMatch(/No se pudo autorizar|Unhandled|uncaught/i);
});
