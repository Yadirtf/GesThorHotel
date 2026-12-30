import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientesDe, HOTELES, lista, sinFugaClientes } from './apoyo-clientes';
import { ponerPrimeros } from './apoyo-clientes-siembra';
import { deDispositivo, entrarCon, marcado, renovar, sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { enviar, nombrar, operador, quitarOperadores, sedeA } from './apoyo-oferta';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { conCookie, deLaApp, usarIpsDesde } from './cliente';

/** Quién ve la lista de clientes (#112): solo la operadora, con código y en su equipo. */
const { hotelA, hotelB } = inject('entorno');
const OP = hotelA.administrador;
const SOLO_OPERADOR = 'consola.solo_operador';

usarIpsDesde(57_000);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await ponerPrimeros([hotelA, hotelB]);
  await quitarOperadores();
});
afterAll(async () => {
  await quitarOperadores();
  await limpiarPines();
});

/** Un extraño recibe siempre lo mismo: ni el cursor ni la forma de la consulta le cuentan nada. */
async function rechazado(
  token: string | null,
  estado: number,
  codigo?: string,
  extra: Record<string, string> = {},
) {
  const vistas = new Set<string>();
  for (const consulta of [
    '',
    `?cursor=${hotelA.empresaId}`,
    `?cursor=${hotelB.empresaId}`,
    '?cursor=x',
    '?cuantos=500',
  ]) {
    const r = await lista(token, consulta, { ...sedeA(), ...extra });
    sinFugaClientes(r, estado, `GET ${consulta}`);
    expect(r.texto).not.toMatch(/Hotel Ataque|clientes/);
    if (codigo) expect(r.json?.codigo).toBe(codigo);
    vistas.add(JSON.stringify([r.json?.codigo, r.json?.mensaje, Object.keys(r.json ?? {})]));
  }
  expect([...vistas]).toHaveLength(1);
}

describe('quien no es operador no ve ningún hotel', () => {
  it('sin sesión, con token inventado o solo con la cookie: 401', async () => {
    const { refresh } = await operador(OP);
    await rechazado(null, 401);
    await rechazado('a.b.c', 401);
    await rechazado(null, 401, undefined, { ...conCookie(refresh), ...deLaApp() });
    await quitarOperadores();
  });

  it('recepción, administrador y dueño de cualquier hotel: el mismo 403', async () => {
    for (const persona of [hotelA.recepcion, hotelA.administrador, hotelA, hotelB])
      await rechazado((await entrarCon(persona)).token, 403, SOLO_OPERADOR);
  });

  it('el token de un hotel retocado con la cuenta y la sesión de la operadora no vale', async () => {
    const buena = await operador(OP);
    const { token } = await entrarCon(hotelB);
    const [cabeza, cuerpo, firma] = token.split('.') as [string, string, string];
    const reclamos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
    const malo = Buffer.from(
      JSON.stringify({ ...reclamos, sub: buena.cuentaId, sid: sidDe(buena.token) }),
    ).toString('base64url');
    await rechazado(`${cabeza}.${malo}.${firma}`, 401);
    await rechazado(`${Buffer.from('{"alg":"none"}').toString('base64url')}.${malo}.`, 401);
    // Ni su dueña, que trabaja en el mismo hotel que la operadora.
    await rechazado((await entrarCon(hotelA)).token, 403, SOLO_OPERADOR);
    await quitarOperadores();
  });
});

describe('la operadora fuera de su puerta', () => {
  it('en un equipo compartido: 403, también al renovar sin su cookie', async () => {
    await nombrar(OP);
    const caja = await marcado((await entrarCon(hotelA)).token);
    const enCaja = await entrarCon(OP, deDispositivo(caja.cookie));
    await rechazado(enCaja.token, 403, SOLO_OPERADOR);
    const r = await renovar(enCaja.refresh);
    if (r.estado === 200) await rechazado(r.json?.tokenAcceso as string, 403, SOLO_OPERADOR);
    else expect(r.estado).toBe(401);
    await quitarOperadores();
  });

  it('con PIN, o a nombre de quien no tiene código: nada', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    await rechazado(token, 403, 'cuenta.requiere_contrasena');
    await rechazado(luis.sesion.token, 403, SOLO_OPERADOR);
    // Ni a mano se nombra operadora a una cuenta sin segundo factor, que es la única que tiene PIN.
    await expect(
      consultar('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [luis.cuentaId]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('una sesión buena que pasa a ser de contraseña sola deja de servir', async () => {
    const { token } = await operador(OP);
    expect((await lista(token)).estado).toBe(200);
    await consultar(`UPDATE plataforma.sesiones SET metodo = 'pwd' WHERE id = $1`, [sidDe(token)]);
    const { estado } = await lista(token);
    expect([401, 403]).toContain(estado);
    await rechazado(token, estado);
    await quitarOperadores();
  });
});

describe('quien dejó de ser operadora', () => {
  it('pierde la lista en la siguiente petición, sin esperar a que venza el token', async () => {
    const { token } = await operador(OP);
    const r = await lista(token);
    sinFugaClientes(r, 200, 'operadora');
    expect(r.cabeceras['cache-control']).toBe('no-store');
    expect(clientesDe(r).map((c) => c.hotelId)).toEqual(
      expect.arrayContaining([hotelA.empresaId, hotelB.empresaId]),
    );
    await quitarOperadores();
    await rechazado(token, 403, SOLO_OPERADOR);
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

  it('suspendida la cuenta: ni un hotel', async () => {
    const { token, cuentaId } = await operador(OP);
    const poner = (estado: string) =>
      consultar('UPDATE plataforma.cuentas SET estado = $2 WHERE id = $1', [cuentaId, estado]);
    const [antes] = await consultar<{ estado: string }>(
      'SELECT estado FROM plataforma.cuentas WHERE id = $1',
      [cuentaId],
    );
    await poner('suspendida');
    try {
      await rechazado(token, 401);
    } finally {
      await poner(antes!.estado);
      await quitarOperadores();
    }
  });
});

describe('desde otro sitio', () => {
  it('otro origen no recibe permiso de CORS para leer la lista', async () => {
    const { token } = await operador(OP);
    for (const origen of ['https://malo.test', 'null', 'https://app.ataque.test.malo.test']) {
      const r = await enviar(token, 'GET', HOTELES, undefined, { Origin: origen });
      expect(r.cabeceras['access-control-allow-origin'], origen).toBeUndefined();
    }
    await quitarOperadores();
  });
});
