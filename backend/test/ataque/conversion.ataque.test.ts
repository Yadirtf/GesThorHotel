import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conCookie, deLaApp, usarIpsDesde } from './cliente';
import { contar, FUGA_CONVERSION, leer, NOMBRES, usarRedesDesde, vaciar } from './apoyo-conversion';
import { deDispositivo, entrarCon, marcado, sidDe } from './apoyo-dispositivos';
import { consultar, limpio } from './apoyo-habitaciones';
import { nombrar, operador, quitarOperadores, sedeA } from './apoyo-oferta';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';

/** Quién lee la conversión (#83): solo la operadora, con código y en su propio equipo. */
const { hotelA, hotelB } = inject('entorno');
const SOLO_OPERADOR = 'consola.solo_operador';

usarIpsDesde(140);
usarRedesDesde(80);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await quitarOperadores();
  await vaciar();
  for (const paso of NOMBRES) expect((await contar({ paso })).estado).toBe(204);
});
afterAll(async () => {
  await quitarOperadores();
  await limpiarPines();
  await vaciar();
});

/** Con el periodo bueno y con uno malo: la puerta va antes que la validación. */
async function rechazado(
  token: string | null,
  estado: number,
  codigo?: string,
  extra: Record<string, string> = {},
) {
  for (const consulta of ['?dias=7', '?dias=8', '']) {
    const r = await leer(token, consulta, { ...sedeA(), ...extra });
    limpio(r, estado, consulta);
    expect(r.texto).not.toMatch(/armador-|cuenta-creada|campos/);
    expect(r.texto).not.toMatch(FUGA_CONVERSION);
    if (codigo) expect(r.json?.codigo).toBe(codigo);
  }
}

describe('quien no es operador', () => {
  it('sin sesión, con token inventado o solo con la cookie: 401', async () => {
    const { refresh } = await operador(hotelB.administrador);
    await rechazado(null, 401);
    await rechazado('a.b.c', 401);
    await rechazado(null, 401, undefined, { ...conCookie(refresh), ...deLaApp() });
    await quitarOperadores();
  });

  it('recepción, administrador y dueño de un hotel: 403', async () => {
    for (const persona of [hotelA.recepcion, hotelA.administrador, hotelA, hotelB])
      await rechazado((await entrarCon(persona)).token, 403, SOLO_OPERADOR);
  });

  it('un token propio con el sid o la cuenta de la operadora no vale, ni sin firma', async () => {
    const buena = await operador(hotelA.administrador);
    const { token } = await entrarCon(hotelB);
    const [cabeza, cuerpo, firma] = token.split('.') as [string, string, string];
    const reclamos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
    const ninguno = Buffer.from('{"alg":"none"}').toString('base64url');
    for (const cambio of [
      { sid: sidDe(buena.token) },
      { sid: sidDe(buena.token), sub: buena.cuentaId },
      { sid: randomUUID() },
    ]) {
      const malo = Buffer.from(JSON.stringify({ ...reclamos, ...cambio })).toString('base64url');
      await rechazado(`${cabeza}.${malo}.${firma}`, 401);
      await rechazado(`${ninguno}.${malo}.`, 401);
    }
    // Ni mandando el sid ajeno por la consulta o una cabecera, con su propia sesión buena.
    const r = await leer(token, `?dias=7&sid=${sidDe(buena.token)}`, {
      'X-Sesion-Id': sidDe(buena.token),
    });
    limpio(r, 403, 'sid por consulta');
    await quitarOperadores();
  });
});

describe('la operadora sin su código', () => {
  it('con la sesión de contraseña sola no lee, y con la de código sí', async () => {
    const { token } = await operador(hotelA.administrador);
    expect((await leer(token)).estado).toBe(200);
    const poner = (metodo: string) =>
      consultar('UPDATE plataforma.sesiones SET metodo = $2 WHERE id = $1', [sidDe(token), metodo]);
    await poner('pwd');
    const r = await leer(token);
    expect([401, 403], r.texto).toContain(r.estado);
    expect(r.texto).not.toMatch(/armador-/);
    await poner('otp');
    expect((await leer(token)).estado).toBe(200);
    await quitarOperadores();
  });

  it('con PIN pide la contraseña, y nombrada tampoco sirven su PIN ni su contraseña sola', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    await rechazado(token, 403, 'cuenta.requiere_contrasena');
    await rechazado(luis.sesion.token, 403, SOLO_OPERADOR);
    await consultar(
      `INSERT INTO plataforma.segundos_factores (cuenta_id, secreto_cifrado, llave, activado_en, ultimo_paso)
       SELECT $1, secreto_cifrado, llave, now(), 0 FROM plataforma.segundos_factores LIMIT 1`,
      [luis.cuentaId],
    );
    try {
      await nombrar(luis);
      await rechazado(token, 401);
      await rechazado(luis.sesion.token, 401);
    } finally {
      await quitarOperadores();
      await consultar('DELETE FROM plataforma.segundos_factores WHERE cuenta_id = $1', [
        luis.cuentaId,
      ]);
    }
  });

  it('en un dispositivo compartido no lee, aunque entre con código', async () => {
    await nombrar(hotelA.administrador);
    const caja = await marcado((await entrarCon(hotelA)).token);
    const { token } = await entrarCon(hotelA.administrador, deDispositivo(caja.cookie));
    await rechazado(token, 403, SOLO_OPERADOR);
    await quitarOperadores();
  });

  it('al quitarla deja de leer en la siguiente petición, con el token vigente', async () => {
    const { token } = await operador(hotelA.administrador);
    expect((await leer(token)).estado).toBe(200);
    await quitarOperadores();
    await rechazado(token, 403, SOLO_OPERADOR);
  });
});

describe('la consulta de la operadora', () => {
  it('periodos raros: 400 limpio; lo bueno trae solo los cinco números y no se guarda', async () => {
    const { token } = await operador(hotelA.administrador);
    for (const consulta of [
      '',
      '?dias=',
      '?dias=8',
      '?dias=-7',
      '?dias=7.0',
      '?dias=07',
      '?dias=7%00',
      '?dias=%EF%BC%97',
      '?dias=1e999',
      '?dias[]=7',
      '?dias[$gt]=1',
      '?dias=7&dias=30',
      '?dias=7;SELECT%201',
      "?dias=7'%20OR%201=1--",
      '?dias=7&empresaId=1',
      '?dias=7&__proto__[x]=1',
      '?dias=%E0%A4%A',
      `?dias=${'7'.repeat(5000)}`,
    ]) {
      const r = await leer(token, consulta);
      limpio(r, 400, consulta.slice(0, 60));
      expect(r.texto, consulta).not.toMatch(FUGA_CONVERSION);
    }
    const r = await leer(token);
    expect(Object.keys(r.json!).sort()).toEqual([...NOMBRES].sort());
    expect(Object.values(r.json!)).toEqual([1, 1, 1, 1, 1]);
    expect(r.cabeceras['cache-control']).toBe('no-store');
    await quitarOperadores();
  });
});
