import { randomUUID } from 'node:crypto';
import { describe, expect, inject, it } from 'vitest';
import { deLaApp, entrarComo, ipNueva, pedir } from './cliente';

/** Intentos de esquivar los frenos y de usar credenciales donde no van. */
const entrar = (correo: string, contrasena: string, desde: number, cabeceras = {}) =>
  pedir('POST', '/api/v1/sesion', {
    cuerpo: { correo, contrasena },
    cabeceras: { ...deLaApp(), ...cabeceras },
    desde,
  });

describe('esquivar los frenos', () => {
  it('fuerza bruta repartida entre IPs: pasado el tope por correo, cada intento pide Turnstile', async () => {
    const correo = `victima-${randomUUID()}@gesthor.test`;
    const estados: number[] = [];
    for (let i = 0; i < 12; i += 1)
      estados.push((await entrar(correo, `mala-${i}`, ipNueva())).estado);
    expect(estados.slice(0, 10).every((e) => e === 401)).toBe(true);
    expect(estados.slice(10)).toEqual([428, 428]);
  });

  it('X-Forwarded-For y CF-Connecting-IP falsos no dan un cupo nuevo del freno', async () => {
    const { correo } = inject('entorno').hotelA;
    const desde = ipNueva();
    const estados: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const falsa = `198.51.100.${i + 10}`;
      const r = await entrar(correo, `mala-${i}`, desde, {
        'X-Forwarded-For': falsa,
        'CF-Connecting-IP': falsa,
        'X-Real-IP': falsa,
      });
      estados.push(r.estado);
    }
    expect(estados.slice(4)).toEqual([429, 429]);
  });
});

describe('credenciales fuera de lugar', () => {
  it('el token de acceso vive como mucho 10 minutos', async () => {
    const { token } = await entrarComo('hotelA');
    const carga = token.split('.')[1] ?? '';
    const { iat, exp } = JSON.parse(Buffer.from(carga, 'base64url').toString()) as {
      iat: number;
      exp: number;
    };
    expect(exp - iat).toBeGreaterThan(0);
    expect(exp - iat).toBeLessThanOrEqual(600);
  });

  it('el refresh no sirve como token de acceso, ni el token va en la consulta', async () => {
    const { token, refresh } = await entrarComo('hotelA');
    const conRefresh = await pedir('GET', '/api/v1/sesion/yo', {
      cabeceras: { Authorization: `Bearer ${refresh}` },
    });
    expect(conRefresh.estado).toBe(401);
    const enConsulta = await pedir('GET', `/api/v1/sesion/yo?access_token=${token}&token=${token}`);
    expect(enConsulta.estado).toBe(401);
  });

  it('el canal de los Workers de borde rechaza peticiones sin firma o con firma inventada', async () => {
    const sinFirma = await pedir('GET', '/api/v1/salud/borde');
    expect([401, 403]).toContain(sinFirma.estado);
    const inventada = await pedir('GET', '/api/v1/salud/borde', {
      cabeceras: {
        'X-Gesthor-Emisor': 'salud-borde',
        'X-Gesthor-Fecha': String(Date.now()),
        'X-Gesthor-Firma': 'a'.repeat(64),
      },
    });
    expect([401, 403]).toContain(inventada.estado);
  });

  it('la salud pública no delata versiones, hosts ni la cadena de conexión', async () => {
    const r = await pedir('GET', '/api/v1/salud');
    expect(r.texto).not.toMatch(/postgres(ql)?:\/\/|127\.0\.0\.1|gesthor_app|node\/?v?\d|Nest/i);
  });
});
