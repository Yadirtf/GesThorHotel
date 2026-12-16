import { describe, expect, inject, it } from 'vitest';
import { deLaApp, ipNueva, pedir } from './cliente';
import {
  aceptarNueva,
  claveNueva,
  codigo,
  como,
  cuentaConUsuario,
  entrar,
  invitar,
  publica,
  RUTA,
  SIN_TRAZA,
  tokenInventado,
} from './apoyo-invitaciones';

/** Ataques al enlace de invitación sin sesión y a la entrada con usuario (#61 parte B, ADR-0013). */
const { hotelA } = inject('entorno');

describe('enlace de invitación: tokens hostiles', () => {
  it('inventado, de otra forma, enorme o con inyección: el mismo 410 (o 400 por tamaño), sin traza', async () => {
    const desde = ipNueva();
    const tokens = [
      tokenInventado(),
      'abc',
      "' OR 1=1 --",
      '../../etc/passwd',
      '\u0000'.repeat(43),
    ];
    const respuestas = await Promise.all(
      tokens.map((token) => publica('consultar', { token }, desde)),
    );
    expect(respuestas.map((r) => r.estado)).toEqual([410, 410, 410, 410, 410]);
    expect(new Set(respuestas.map((r) => r.texto)).size).toBe(1);
    const enorme = await publica('consultar', { token: 'a'.repeat(100_000) });
    const tipo = await publica('consultar', { token: { $ne: null } });
    const proto = await pedir('POST', '/api/v1/invitaciones/consultar', {
      crudo: '{"token":"x","__proto__":{"admin":true}}',
      cabeceras: deLaApp(),
      desde: ipNueva(),
    });
    for (const r of [enorme, tipo, proto]) {
      expect(r.estado).toBe(400);
      expect(r.texto).not.toMatch(SIN_TRAZA);
    }
  });

  it('Origin ajeno o sin la marca anti-CSRF: 403 en consultar y aceptar', async () => {
    const inv = await invitar(await como('dueno'), hotelA.sedeId);
    for (const ruta of ['consultar', 'aceptar']) {
      const cuerpo = { tipo: 'nueva', token: inv.token, nombre: 'X', contrasena: claveNueva() };
      const cuerpoRuta = ruta === 'consultar' ? { token: inv.token } : cuerpo;
      const ajenas: Record<string, string>[] = [
        { Origin: 'https://malo.example', 'X-Gesthor-Csrf': '1' },
        { Origin: deLaApp().Origin! },
        {},
      ];
      for (const cabeceras of ajenas) {
        const r = await pedir('POST', `/api/v1/invitaciones/${ruta}`, {
          cuerpo: cuerpoRuta,
          cabeceras,
          desde: ipNueva(),
        });
        expect([r.estado, codigo(r)], `${ruta} ${JSON.stringify(cabeceras)}`).toEqual([
          403,
          'sesion.origen',
        ]);
      }
    }
    expect((await publica('consultar', { token: inv.token })).estado).toBe(200);
  });

  it('una ráfaga contra consultar desde una IP termina en 429', async () => {
    const desde = ipNueva();
    const estados = [];
    for (let i = 0; i < 15; i += 1)
      estados.push((await publica('consultar', { token: tokenInventado() }, desde)).estado);
    expect(estados).toContain(429);
    expect(estados.filter((e) => e === 410).length).toBeLessThanOrEqual(10);
  });
});

describe('aceptar una invitación', () => {
  it('doble aceptación en paralelo: una sola cuenta, el resto 410 y nunca 500', async () => {
    const inv = await invitar(await como('dueno'), hotelA.sedeId);
    const respuestas = await Promise.all(Array.from({ length: 5 }, () => aceptarNueva(inv.token)));
    const estados = respuestas.map((r) => r.estado).sort();
    expect(estados).toEqual([201, 410, 410, 410, 410]);
    const dueno = await como('dueno');
    const equipo = JSON.stringify((await dueno('GET', '/api/v1/equipo')).json);
    expect(equipo.split(inv.usuario).length - 1).toBe(1);
  });

  it('aceptar mientras se anula o reenvía: una gana, sin 500 ni deadlock', async () => {
    const dueno = await como('dueno');
    const vistos: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      const inv = await invitar(dueno, hotelA.sedeId);
      const accion = i % 2 ? 'anular' : 'reenviar';
      const [aceptar, otra] = await Promise.all([
        aceptarNueva(inv.token),
        new Promise((r) => setTimeout(r, i)).then(() =>
          dueno('POST', `${RUTA}/${inv.invitacionId}/${accion}`),
        ),
      ]);
      vistos.push(`${accion} ${aceptar.estado}/${otra.estado}`);
    }
    const validos = new Set([
      'anular 201/409',
      'anular 410/204',
      'reenviar 201/409',
      'reenviar 410/200',
    ]);
    expect(vistos.filter((v) => !validos.has(v))).toEqual([]);
  }, 60_000);

  it('nombre con NUL, 10 KB o solo espacios al aceptar: 4xx, nunca 500', async () => {
    const inv = await invitar(await como('dueno'), hotelA.sedeId);
    for (const nombre of ['Ana\u0000Nul', 'x'.repeat(10_240), '     ', '​​']) {
      const r = await publica('aceptar', {
        tipo: 'nueva',
        token: inv.token,
        nombre,
        contrasena: claveNueva(),
      });
      expect([400, 422], JSON.stringify(nombre).slice(0, 30)).toContain(r.estado);
      expect(r.texto).not.toMatch(SIN_TRAZA);
    }
    expect((await publica('consultar', { token: inv.token })).estado).toBe(200);
  });

  it('"existente" con la cuenta de otra persona y clave equivocada: 401 igual que una que no existe y 429 tras 5', async () => {
    const victima = await cuentaConUsuario();
    const inv = await invitar(await como('dueno'), hotelA.sedeId);
    const desde = ipNueva();
    const probar = (identificador: string) =>
      publica(
        'aceptar',
        { tipo: 'existente', token: inv.token, identificador, contrasena: 'equivocada-123' },
        desde,
      );
    const inexistente = await probar('nadie.existe');
    const otra = await probar(victima.usuario);
    expect([inexistente.estado, otra.estado]).toEqual([401, 401]);
    expect(inexistente.json).toEqual(otra.json);
    const siguientes = [];
    for (let i = 0; i < 4; i += 1) siguientes.push((await probar(victima.usuario)).estado);
    expect(siguientes).toContain(429);
    // El freno es el mismo de /sesion: desde esa IP, ni con la clave correcta.
    expect((await entrar(victima.usuario, victima.contrasena, desde)).estado).toBe(429);
    expect((await publica('consultar', { token: inv.token })).estado).toBe(200);
  });

  it('"existente" con su propia cuenta la une al hotel; repetir da 410 y no duplica', async () => {
    const yo = await cuentaConUsuario();
    const inv = await invitar(await como('dueno'), hotelA.sedeId);
    const cuerpo = {
      tipo: 'existente',
      token: inv.token,
      identificador: yo.usuario,
      contrasena: yo.contrasena,
    };
    const [r1, r2] = await Promise.all([publica('aceptar', cuerpo), publica('aceptar', cuerpo)]);
    expect([r1.estado, r2.estado].sort()).toEqual([201, 410]);
    const sesion = await entrar(yo.usuario, yo.contrasena);
    expect([sesion.estado, codigo(sesion)]).toEqual([409, 'sesion.elegir_empresa']);
  });
});

describe('entrar con usuario o correo', () => {
  it('no enumera: usuario existente con clave mala, inexistente, mal formado o inyectado dan lo mismo', async () => {
    const { usuario } = await cuentaConUsuario();
    const casos = [
      usuario,
      'nadie.existe',
      'NO VALIDO',
      "a.b' OR '1'='1",
      `${usuario}\u0000`,
      'ñandú.sede',
    ];
    const respuestas = await Promise.all(casos.map((id) => entrar(id, 'equivocada-123')));
    expect(respuestas.map((r) => r.estado)).toEqual(casos.map(() => 401));
    expect(new Set(respuestas.map((r) => r.texto)).size).toBe(1);
  });

  it('el usuario entra con mayúsculas y espacios, y el campo viejo «correo» sigue sirviendo', async () => {
    const yo = await cuentaConUsuario();
    expect((await entrar(`  ${yo.usuario.toUpperCase()} `, yo.contrasena)).estado).toBe(200);
    const viejo = await pedir('POST', '/api/v1/sesion', {
      cuerpo: { correo: yo.usuario, contrasena: yo.contrasena },
      cabeceras: deLaApp(),
      desde: ipNueva(),
    });
    expect(viejo.estado).toBe(200);
  });
});
