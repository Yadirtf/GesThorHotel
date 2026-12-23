import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import {
  alDecir,
  conectar,
  crudo,
  LISTA,
  redNueva,
  saludo,
  suscrita,
  VIVO,
  vivoHttp,
} from './apoyo-tiempo-real';
import { conCookie, entrarComo, usarIpsDesde } from './cliente';

/** La puerta de WebSocket (#85, ADR-0023): quién llega a abrir y qué pasa con lo que no es una apertura legítima. */
const { hotelA, origen } = inject('entorno');
const marca = registroDesde().length;
const estadoDe = (texto: string): number => Number(/^HTTP\/1\.1 (\d{3})/.exec(texto)?.[1] ?? 0);
let ana: Empleado;

usarIpsDesde(200);
beforeAll(async () => {
  [ana] = (await recepcionistas(1)) as [Empleado];
});
afterAll(despedir);

describe('origen', () => {
  it('ausente, falso, null o parecido: 403 sin abrir', async () => {
    const falsos = [
      undefined,
      '',
      'null',
      'https://evil.co',
      `${origen}.evil.co`,
      `${origen}/`,
      `${origen}:443`,
      `${origen}:8443`,
      origen.replace('https', 'http'),
      origen.toUpperCase(),
      origen.replace('app.', 'app-'),
      `https://evil.co#${origen}`,
      `https://evil.co, ${origen}`,
      'file://',
    ];
    const desde = redNueva();
    for (const falso of falsos) {
      const cabeceras: Record<string, string> = falso === undefined ? {} : { Origin: falso };
      expect(await conectar({ cabeceras, desde }).estado, String(falso)).toBe(403);
    }
  });

  it('repetido no deja elegir el bueno, y otras cabeceras no lo reemplazan', async () => {
    const dos = await crudo([saludo(VIVO, ['Origin: https://evil.co'])]);
    expect(estadoDe(dos.texto)).toBe(403);
    const cabeceras = {
      Origin: 'https://evil.co',
      Referer: `${origen}/`,
      'Sec-WebSocket-Origin': origen,
      'X-Forwarded-Host': 'app.ataque.test',
    };
    expect(await conectar({ cabeceras }).estado).toBe(403);
  });

  it('la cookie de sesión de la víctima no abre nada desde otra página ni reemplaza el token', async () => {
    const { refresh } = await entrarComo('hotelA', undefined, 'recepcion');
    const ajena = { Origin: 'https://evil.co', ...conCookie(refresh) };
    expect(await conectar({ cabeceras: ajena }).estado).toBe(403);
    const propia = { Origin: origen, ...conCookie(refresh) };
    for (const mensaje of [
      { sedeId: hotelA.sedeId },
      { token: '', sedeId: hotelA.sedeId },
      { token: null, sedeId: hotelA.sedeId },
      { token: refresh, sedeId: hotelA.sedeId },
    ])
      expect(await alDecir(mensaje, { cabeceras: propia }), JSON.stringify(mensaje)).toBe(4400);
  });
});

describe('ruta', () => {
  it('con token, mayúsculas, barra, punto o codificada: 404 sin abrir', async () => {
    const desde = redNueva();
    for (const ruta of [
      `${VIVO}?token=${ana.token}`,
      `${VIVO}/`,
      `/${VIVO}`,
      '/api/v1/TIEMPO-REAL',
      '/API/v1/tiempo-real',
      '/api/v1/tiempo%2Dreal',
      '/api/v1/tiempo-real%00',
      '/api/v1/tiempo-real;a=1',
      '/api/v2/tiempo-real',
      '/tiempo-real',
      '/',
      '/socket.io/',
      '/api/v1/reservas',
    ]) {
      const cabeceras = { Origin: origen, Authorization: `Bearer ${ana.token}` };
      expect(await conectar({ ruta, cabeceras, desde }).estado, ruta).toBe(404);
    }
    // El cliente de WebSocket limpia estas antes de mandarlas: van a mano.
    for (const ruta of [`http://127.0.0.1${VIVO}`, `${VIVO}?`, '/api/v1/x/%2e%2e/tiempo-real'])
      expect(estadoDe((await crudo([saludo(ruta)])).texto), ruta).toBe(404);
  });

  it('el token de la dirección no queda en el registro', () => {
    expect(registroDesde(marca)).not.toContain(ana.token.slice(-40));
  });

  it('por HTTP normal no existe', async () => {
    const r = await ana.llamar('GET', VIVO);
    expect(r.estado).toBe(404);
  });
});

describe('aperturas mal hechas', () => {
  it('método, versión o llave malos: un 4xx, se corta y la API sigue', async () => {
    const casos: [string, string][] = [
      ['POST', saludo(VIVO, ['Content-Length: 0'], 'POST')],
      ['sin llave', saludo().replace(/Sec-WebSocket-Key.*\r\n/, '')],
      ['llave corta', saludo().replace(/Key: .*\r\n/, 'Key: abc\r\n')],
      ['versión 1', saludo().replace('Version: 13', 'Version: 1')],
      ['subprotocolo roto', saludo(VIVO, ['Sec-WebSocket-Protocol: a,,b'])],
    ];
    for (const [muestra, texto] of casos) {
      const r = await crudo([texto]);
      expect(estadoDe(r.texto), muestra).toBeGreaterThanOrEqual(400);
      expect(estadoDe(r.texto), muestra).toBeLessThan(500);
      expect(r.cortada, muestra).toBe(true);
      expect(r.texto, muestra).not.toMatch(/at \w+ \(|node_modules|Error/);
    }
    expect(await vivoHttp()).toBe(200);
  });

  it('no negocia compresión, aunque el cliente la pida', async () => {
    const r = await crudo([saludo(VIVO, ['Sec-WebSocket-Extensions: permessage-deflate'])], 300);
    expect(estadoDe(r.texto)).toBe(101);
    expect(r.texto).not.toMatch(/extensions/i);
  });

  it('un upgrade a otra ruta no esconde una segunda petición: una sola respuesta y se corta', async () => {
    const oculta = `GET /api/v1/salud/vivo HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n`;
    for (const primera of [
      saludo('/api/v1/reservas'),
      saludo('/api/v1/reservas', ['Content-Length: 5'], 'POST'),
      saludo('/api/v1/reservas', ['Transfer-Encoding: chunked'], 'POST'),
      saludo(VIVO).replace('Version: 13', 'Version: 1'),
    ]) {
      const r = await crudo([primera + oculta, oculta]);
      expect(r.texto.match(/HTTP\/1\.1 /g), primera.slice(0, 60)).toHaveLength(1);
      expect(estadoDe(r.texto)).toBeGreaterThanOrEqual(400);
      expect(r.cortada).toBe(true);
    }
  });

  it('una petición oculta tras un upgrade aceptado es una trama rota, no HTTP', async () => {
    const oculta = `GET /api/v1/salud/vivo HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n`;
    const r = await crudo([saludo() + oculta]);
    expect(r.texto.match(/HTTP\/1\.1 /g)).toHaveLength(1);
    expect(r.texto).not.toMatch(/"estado"/);
  });

  it('Upgrade en una petición HTTP legítima no le cambia el resultado a la app', async () => {
    const r = await crudo([
      'GET /api/v1/salud/vivo HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: Upgrade, HTTP2-Settings\r\nUpgrade: h2c\r\nHTTP2-Settings: AAMAAABkAAQAAP__\r\n\r\n',
    ]);
    // RFC 9110 §7.8: un servidor que no habla el protocolo ofrecido responde como si no se lo hubieran ofrecido.
    expect(estadoDe(r.texto)).toBe(200);
  });

  it('después de todo esto la puerta legítima sigue abriendo', async () => {
    const cliente = await suscrita(ana.token, hotelA.sedeId);
    expect(cliente.mensajes).toEqual([LISTA]);
    cliente.socket.close();
    await cliente.cierre;
  });
});
