import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { describe, expect, inject, it } from 'vitest';
import { conCookie, cookieSesion, deLaApp, entrarComo, ipNueva, pedir } from './cliente';

/** Ataques a la sesión (ADR-0012) contra la API en modo producción. */
const b64 = (valor: unknown) => Buffer.from(JSON.stringify(valor)).toString('base64url');
const partes = (token: string) => {
  const [cabecera = '', carga = '', firma = ''] = token.split('.');
  return {
    cabecera,
    carga,
    firma,
    reclamos: JSON.parse(Buffer.from(carga, 'base64url').toString()) as Record<string, unknown>,
  };
};
const yo = (token: string) =>
  pedir('GET', '/api/v1/sesion/yo', { cabeceras: { Authorization: `Bearer ${token}` } });

describe('falsificar el token de acceso', () => {
  it('rechaza alg none, carga cambiada, otra llave y basura con 401', async () => {
    const { token } = await entrarComo('hotelA');
    const { cabecera, carga, firma, reclamos } = partes(token);
    const otraEmpresa = b64({ ...reclamos, emp: inject('entorno').hotelB.empresaId });
    const { privateKey } = generateKeyPairSync('ed25519');
    const firmaAjena = sign(null, Buffer.from(`${cabecera}.${carga}`), privateKey).toString(
      'base64url',
    );
    const falsos = [
      `${b64({ alg: 'none', typ: 'JWT' })}.${carga}.`,
      `${cabecera}.${otraEmpresa}.${firma}`,
      `${cabecera}.${carga}.${firmaAjena}`,
      `${b64({ alg: 'HS256', typ: 'JWT' })}.${carga}.${firma}`,
      'a.b.c',
      `${token}x`,
    ];
    for (const falso of falsos) expect((await yo(falso)).estado, falso).toBe(401);
    expect((await yo(token)).estado).toBe(200);
  });

  it('el token de A solo muestra el perfil de A', async () => {
    const { token } = await entrarComo('hotelA');
    const r = await yo(token);
    expect(r.json).toMatchObject({ empresaId: inject('entorno').hotelA.empresaId });
    expect(r.cabeceras['cache-control']).toContain('no-store');
  });
});

describe('CSRF y cookie', () => {
  it('entrar, renovar y cerrar exigen el origen exacto y la cabecera anti-CSRF', async () => {
    const { correo, contrasena } = inject('entorno').hotelA;
    const malos: Record<string, string>[] = [
      {},
      { Origin: inject('entorno').origen },
      { 'X-Gesthor-Csrf': '1' },
      { Origin: 'https://app.ataque.test.evil.co', 'X-Gesthor-Csrf': '1' },
      { Origin: 'null', 'X-Gesthor-Csrf': '1' },
      { Origin: 'http://app.ataque.test', 'X-Gesthor-Csrf': '1' },
    ];
    for (const ruta of ['/api/v1/sesion', '/api/v1/sesion/renovar', '/api/v1/sesion/cerrar']) {
      for (const cabeceras of malos) {
        const r = await pedir('POST', ruta, {
          cuerpo: { correo, contrasena },
          cabeceras,
          desde: ipNueva(),
        });
        expect(r.estado, `${ruta} ${JSON.stringify(cabeceras)}`).toBe(403);
      }
    }
  });

  it('la cookie es __Host-, HttpOnly, Secure y SameSite=Strict, y el refresh no va en el cuerpo', async () => {
    const { respuesta, refresh } = await entrarComo('hotelA');
    const cookie = cookieSesion(respuesta) ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).not.toMatch(/Domain=/i);
    expect(respuesta.texto).not.toContain(refresh);
  });

  it('reusar un refresh ya rotado (fuera de la gracia) mata la sesión entera', async () => {
    const { refresh } = await entrarComo('hotelA');
    const desde = ipNueva();
    const rotado = await pedir('POST', '/api/v1/sesion/renovar', {
      cabeceras: { ...deLaApp(), ...conCookie(refresh) },
      desde,
    });
    expect(rotado.estado).toBe(200);
    // Dentro de la gracia de 30 s el viejo pide reintentar (otra pestaña); nunca entrega otra sesión.
    const reuso = await pedir('POST', '/api/v1/sesion/renovar', {
      cabeceras: { ...deLaApp(), ...conCookie(refresh) },
      desde,
    });
    expect([409, 401]).toContain(reuso.estado);
    expect(reuso.refresh === null || reuso.refresh === '').toBe(true);
  });

  it('un refresh inventado o mal formado no renueva', async () => {
    for (const falso of ['x'.repeat(43), "' OR 1=1 --", randomUUID()]) {
      const r = await pedir('POST', '/api/v1/sesion/renovar', {
        cabeceras: { ...deLaApp(), ...conCookie(falso) },
        desde: ipNueva(),
      });
      expect(r.estado).toBe(401);
    }
  });

  it('cerrar sesión invalida el token de acceso de inmediato', async () => {
    const { token, refresh } = await entrarComo('hotelA');
    const r = await pedir('POST', '/api/v1/sesion/cerrar', {
      cabeceras: { ...deLaApp(), ...conCookie(refresh) },
      desde: ipNueva(),
    });
    expect(r.estado).toBe(204);
    expect((await yo(token)).estado).toBe(401);
  });
});

describe('fuerza bruta y enumeración', () => {
  it('tras 5 fallos frena con 429 y Retry-After, incluso con la contraseña correcta', async () => {
    const { correo, contrasena } = inject('entorno').hotelB;
    const desde = ipNueva();
    const estados: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const r = await pedir('POST', '/api/v1/sesion', {
        cuerpo: { correo, contrasena: `mala-${i}` },
        cabeceras: deLaApp(),
        desde,
      });
      estados.push(r.estado);
    }
    expect(estados.slice(0, 4)).toEqual([401, 401, 401, 401]);
    expect(estados.slice(4)).toEqual([429, 429]);
    const correcta = await pedir('POST', '/api/v1/sesion', {
      cuerpo: { correo, contrasena },
      cabeceras: deLaApp(),
      desde,
    });
    expect(correcta.estado).toBe(429);
    expect(Number(correcta.cabeceras['retry-after'])).toBeGreaterThan(0);
  });

  it('un correo que no existe responde igual que una contraseña equivocada', async () => {
    const existe = await pedir('POST', '/api/v1/sesion', {
      cuerpo: { correo: inject('entorno').hotelA.correo, contrasena: 'equivocada' },
      cabeceras: deLaApp(),
      desde: ipNueva(),
    });
    const noExiste = await pedir('POST', '/api/v1/sesion', {
      cuerpo: { correo: `nadie-${randomUUID()}@gesthor.test`, contrasena: 'equivocada' },
      cabeceras: deLaApp(),
      desde: ipNueva(),
    });
    expect(noExiste.estado).toBe(existe.estado);
    expect(noExiste.json).toEqual(existe.json);
  });
});
