import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  buscar,
  CONSULTAS,
  CORTESIAS,
  cortesia,
  dar,
  fotoDerechos,
  FUGA_CORTESIAS,
  nitDe,
  sinFuga,
} from './apoyo-cortesias';
import { deDispositivo, entrarCon, marcado, renovar, sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { enviar, nombrar, operador, quitarOperadores, sedeA } from './apoyo-oferta';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { conCookie, deLaApp, usarIpsDesde } from './cliente';

/** Quién busca hoteles por NIT y da módulos (#74): solo la operadora, con código y en su equipo. */
const { hotelA, hotelB } = inject('entorno');
const OP = hotelA.administrador;
const SOLO_OPERADOR = 'consola.solo_operador';
const SIN_REGISTRAR = '899999068';
let nitA: string;
let nitB: string;

usarIpsDesde(16);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await quitarOperadores();
  [nitA, nitB] = [await nitDe(hotelA), await nitDe(hotelB)];
});
afterAll(async () => {
  await quitarOperadores();
  await limpiarPines();
});

/** Todas las respuestas a un extraño son la misma: ni el NIT, ni la sede ni la forma del cuerpo cambian nada. */
async function rechazado(
  token: string | null,
  estado: number,
  codigo?: string,
  extra: Record<string, string> = {},
) {
  const antes = await fotoDerechos();
  const vistas = new Set<string>();
  for (const [metodo, ruta, cuerpo] of [
    ['POST', CONSULTAS, { nit: nitA }],
    ['POST', CONSULTAS, { nit: nitB }],
    ['POST', CONSULTAS, { nit: SIN_REGISTRAR }],
    ['POST', CONSULTAS, { nit: 'x' }],
    ['POST', CONSULTAS, { nada: 1 }],
    ['POST', CORTESIAS, cortesia(hotelB.empresaId)],
    ['POST', CORTESIAS, cortesia(hotelA.empresaId, { sedeId: hotelA.sedeId, origen: 'prueba' })],
    ['POST', CORTESIAS, cortesia(SIN_REGISTRAR)],
    ['POST', CORTESIAS, { nada: 1 }],
  ] as const) {
    const r = await enviar(token, metodo, ruta, cuerpo, { ...sedeA(), ...extra });
    sinFuga(r, estado, `${metodo} ${ruta} ${JSON.stringify(cuerpo)}`);
    if (codigo) expect(r.json?.codigo).toBe(codigo);
    vistas.add(JSON.stringify([r.json?.codigo, r.json?.mensaje, Object.keys(r.json ?? {})]));
  }
  expect([...vistas]).toHaveLength(1);
  expect(await fotoDerechos()).toEqual(antes);
}

describe('quien no es operador no entra ni averigua si un NIT está registrado', () => {
  it('sin sesión, con token inventado o solo con la cookie: 401', async () => {
    const { refresh } = await operador(OP);
    await rechazado(null, 401);
    await rechazado('a.b.c', 401);
    await rechazado(null, 401, undefined, { ...conCookie(refresh), ...deLaApp() });
    await quitarOperadores();
  });

  it('recepción, administrador y dueño, con el NIT propio o ajeno: el mismo 403', async () => {
    for (const persona of [hotelA.recepcion, hotelA.administrador, hotelA, hotelB])
      await rechazado((await entrarCon(persona)).token, 403, SOLO_OPERADOR);
  });

  it('el token de un hotel retocado con el sid o la cuenta de la operadora no vale', async () => {
    const buena = await operador(OP);
    const { token } = await entrarCon(hotelB);
    const [cabeza, cuerpo, firma] = token.split('.') as [string, string, string];
    const reclamos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
    const malo = Buffer.from(
      JSON.stringify({ ...reclamos, sub: buena.cuentaId, sid: sidDe(buena.token) }),
    ).toString('base64url');
    await rechazado(`${cabeza}.${malo}.${firma}`, 401);
    await rechazado(`${Buffer.from('{"alg":"none"}').toString('base64url')}.${malo}.`, 401);
    await quitarOperadores();
  });

  it('una operadora nombrada no abre la puerta a los demás de su hotel', async () => {
    await operador(OP);
    await rechazado((await entrarCon(hotelA)).token, 403, SOLO_OPERADOR);
    await quitarOperadores();
  });
});

describe('la operadora fuera de su puerta', () => {
  it('en un dispositivo compartido: 403, también al renovar sin su cookie', async () => {
    await nombrar(OP);
    const caja = await marcado((await entrarCon(hotelA)).token);
    const enCaja = await entrarCon(OP, deDispositivo(caja.cookie));
    await rechazado(enCaja.token, 403, SOLO_OPERADOR);
    const r = await renovar(enCaja.refresh);
    if (r.estado === 200) await rechazado(r.json?.tokenAcceso as string, 403, SOLO_OPERADOR);
    else expect(r.estado).toBe(401);
    await quitarOperadores();
  });

  it('con PIN, o con una sesión abierta sin código: nada', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    await rechazado(token, 403, 'cuenta.requiere_contrasena');
    await rechazado(luis.sesion.token, 403, SOLO_OPERADOR);
    // La sesión buena de la operadora, como si se hubiera abierto con la contraseña sola.
    const op = await operador(OP);
    expect((await buscar(op.token, { nit: nitB })).estado).toBe(200);
    await consultar(`UPDATE plataforma.sesiones SET metodo = 'pwd' WHERE id = $1`, [
      sidDe(op.token),
    ]);
    const r = await buscar(op.token, { nit: nitB });
    expect([401, 403]).toContain(r.estado);
    await rechazado(op.token, r.estado);
    await quitarOperadores();
  });
});

describe('quien dejó de ser operadora', () => {
  it('al quitar su fila pierde las dos rutas en la siguiente petición, sin esperar a que venza el token', async () => {
    const { token } = await operador(OP);
    const r = await buscar(token, { nit: nitB });
    sinFuga(r, 200, 'buscar');
    expect(r.cabeceras['cache-control']).toBe('no-store');
    await quitarOperadores();
    await rechazado(token, 403, SOLO_OPERADOR);
  });

  it('destituida mientras busca y da: cada respuesta es entera o un 403, y nada se escribe', async () => {
    const { token } = await operador(OP);
    const antes = await fotoDerechos();
    const enVuelo = Array.from({ length: 24 }, (_, i) =>
      i % 3 ? buscar(token, { nit: nitB }) : dar(token, cortesia(hotelB.empresaId)),
    );
    await quitarOperadores();
    for (const r of await Promise.all(enVuelo)) {
      expect([200, 403, 409], r.texto).toContain(r.estado);
      expect(r.texto).not.toMatch(FUGA_CORTESIAS);
    }
    await rechazado(token, 403, SOLO_OPERADOR);
    expect(await fotoDerechos()).toEqual(antes);
  });

  it('con la sesión cerrada: 401', async () => {
    const { token, refresh } = await operador(OP);
    const r = await enviar(token, 'POST', '/api/v1/sesion/cerrar', undefined, {
      ...conCookie(refresh),
      ...deLaApp(),
    });
    expect(r.estado, r.texto).toBeLessThan(300);
    await rechazado(token, 401);
    await quitarOperadores();
  });
});
