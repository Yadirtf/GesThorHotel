import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { deDispositivo, entrarCon, type Marcado, marcado, type Sesion } from './apoyo-dispositivos';
import { consultar, limpio, registroDesde } from './apoyo-habitaciones';
import {
  abrirConPin,
  conPin,
  contadores,
  definirPin,
  ENTRAR_PIN,
  FUGA_PIN,
  limpiarPines,
  MI_PIN,
  type Persona,
  personaConPin,
} from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { cookieSesion, deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Entrar con PIN (#66): el origen, los cuerpos hostiles y que ni el PIN ni la cookie queden escritos. */
const { hotelA, hotelB, origen } = inject('entorno');
const marca = registroDesde().length;
let dueno: Sesion;
let caja: Marcado;
let luis: Persona & { sesion: Sesion };

usarIpsDesde(155);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  dueno = await entrarCon(hotelA);
  caja = await marcado(dueno.token);
  luis = await personaConPin();
});
afterAll(limpiarPines);

describe('origen, cuerpo y fugas', () => {
  it('sin el origen exacto y la marca anti-CSRF: 403, sin cookie y sin gastar intentos', async () => {
    const d = await marcado(dueno.token);
    const malas: Record<string, string>[] = [
      { Origin: 'https://malo.test' },
      { Origin: `${origen}.malo.test` },
      { Origin: 'null' },
      { Origin: '' },
      { 'X-Gesthor-Csrf': '0' },
      { 'X-Gesthor-Csrf': '' },
    ];
    for (const cabeceras of malas) {
      const r = await conPin(d.cookie, luis.miembroId, luis.pin, { cabeceras });
      limpio(r, 403, JSON.stringify(cabeceras));
      expect(cookieSesion(r)).toBeUndefined();
    }
    const leer = await pedir('GET', `${ENTRAR_PIN}/personas`, {
      cabeceras: { Cookie: deDispositivo(d.cookie), Origin: 'https://malo.test' },
      desde: ipNueva(),
    });
    expect(leer.cabeceras['access-control-allow-origin'] ?? '').not.toMatch(/malo|\*/);
    expect((await contadores(d.id)).dispositivo).toBe(0);
  });

  it('tipos cambiados, campos de más, JSON roto o enorme: 4xx, nada contado y sin traza', async () => {
    const d = await marcado(dueno.token);
    const id = luis.miembroId;
    const pines: unknown[] = [
      123456,
      null,
      [luis.pin],
      { $ne: '' },
      `${luis.pin}\n`,
      ` ${luis.pin}`,
      '١٢٣٤٥٦',
      '12345',
      '1'.repeat(9999),
    ];
    const cuerpos: unknown[] = [
      ...pines.map((pin) => ({ miembroId: id, pin })),
      ...["' OR 1=1 --", null, [id], `${id}\u0000`, ''].map((m) => ({
        miembroId: m,
        pin: luis.pin,
      })),
      ...['empresaId', 'sedeId', 'metodo', 'cuentaId', 'dispositivo'].map((k) => ({
        miembroId: id,
        pin: luis.pin,
        [k]: hotelB.empresaId,
      })),
      [],
      null,
    ];
    const crudos = [
      ...cuerpos.map((c) => JSON.stringify(c)),
      '{"pin":',
      `{"miembroId":"${id}","pin":"${luis.pin}","__proto__":{"metodo":"pwd"}}`,
    ];
    const cabeceras = { ...deLaApp(), Cookie: deDispositivo(d.cookie) };
    for (const crudo of crudos) {
      const r = await pedir('POST', ENTRAR_PIN, { crudo, cabeceras, desde: ipNueva() });
      limpio(r, 400, crudo.slice(0, 80));
      expect(r.texto).not.toMatch(FUGA_PIN);
    }
    const enorme = JSON.stringify({ miembroId: id, pin: 'x'.repeat(2_000_000) });
    limpio(
      await pedir('POST', ENTRAR_PIN, { crudo: enorme, cabeceras, desde: ipNueva() }),
      413,
      'enorme',
    );
    expect((await contadores(d.id)).dispositivo).toBe(0);
  });
  it('en «Tu PIN»: obvios, tipos y campos de más dan 400 sin comprobar la contraseña; sin token, 401', async () => {
    const token = luis.sesion.token;
    for (const pin of [
      '111111',
      '123456',
      '654321',
      '567890',
      '098765',
      '12345',
      '1234567',
      'abcdef',
      '１２３４５６',
      482915,
      null,
      ['482915'],
      '',
    ])
      limpio(await definirPin(token, pin, 'equivocada'), 400, JSON.stringify(pin));
    for (const clave of [null, 7, {}, '', 'x'.repeat(10_000)])
      limpio(await definirPin(token, luis.pin, clave), 400, JSON.stringify(clave).slice(0, 40));
    for (const metodo of ['GET', 'PUT', 'DELETE'])
      expect((await pedir(metodo, MI_PIN, { desde: ipNueva() })).estado).toBe(401);
    expect((await definirPin(token, luis.pin, luis.contrasena)).estado).toBe(204);
  });

  it('ni el PIN, ni su hash, ni la cookie quedan en el registro, la auditoría o la cola', async () => {
    await abrirConPin(caja.cookie, luis);
    const filas = await consultar<{ t: string }>(
      `SELECT carga::text AS t FROM plataforma.outbox UNION ALL SELECT to_jsonb(a)::text FROM auditoria a`,
      [],
    );
    const cargas = filas.map((f) => f.t).join('\n');
    const registro = registroDesde(marca);
    for (const secreto of [`"${luis.pin}"`, luis.contrasena, caja.cookie, '$argon2id'])
      for (const [donde, texto] of [
        ['registro', registro],
        ['cola y auditoría', cargas],
      ] as const)
        expect(texto.includes(secreto), `${donde}: ${secreto.slice(0, 9)}`).toBe(false);
    expect(registro).not.toMatch(/Failed query|frenos_pin/);
  });
});
