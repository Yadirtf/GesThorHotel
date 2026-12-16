import { describe, expect, inject, it } from 'vitest';
import { deLaApp, entrarComo, ipNueva, pedir } from './cliente';

/** La superficie de la API en modo producción: cabeceras, CORS, rutas cerradas, errores y entradas hostiles. */
describe('cabeceras y CORS', () => {
  it('pone las cabeceras de seguridad y no delata el framework', async () => {
    const r = await pedir('GET', '/api/v1/salud/vivo');
    expect(r.cabeceras['strict-transport-security']).toMatch(/max-age=\d{7,}/);
    expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
    expect(r.cabeceras['content-security-policy']).toBeDefined();
    expect(r.cabeceras['x-powered-by']).toBeUndefined();
  });

  it('no refleja un origen ajeno con credenciales', async () => {
    for (const origen of ['https://evil.co', 'null', 'https://app.ataque.test.evil.co']) {
      const r = await pedir('OPTIONS', '/api/v1/sesion', {
        cabeceras: { Origin: origen, 'Access-Control-Request-Method': 'POST' },
      });
      expect(r.cabeceras['access-control-allow-origin'], origen).not.toBe(origen);
      expect(r.cabeceras['access-control-allow-origin']).not.toBe('*');
    }
    const propio = await pedir('OPTIONS', '/api/v1/sesion', {
      cabeceras: { Origin: inject('entorno').origen, 'Access-Control-Request-Method': 'POST' },
    });
    expect(propio.cabeceras['access-control-allow-origin']).toBe(inject('entorno').origen);
  });
});

describe('rutas cerradas por defecto', () => {
  it('sin token, toda ruta que no es pública responde 401 o 404, nunca datos', async () => {
    for (const ruta of [
      '/api/v1/sesion/yo',
      '/api/v1/empresas',
      '/api/v1/admin',
      '/api/v2/sesion/yo',
    ]) {
      const r = await pedir('GET', ruta);
      expect([401, 404], ruta).toContain(r.estado);
    }
  });

  it('el registro público está cerrado en producción sin Turnstile', async () => {
    const r = await pedir('POST', '/api/v1/empresas/registro', {
      cuerpo: {
        empresa: { nit: '900123456', razonSocial: 'Hotel Intruso SAS' },
        sede: { nombre: 'Intruso', ciudad: 'Cali, Valle del Cauca' },
        dueno: {
          nombre: 'Intruso',
          correo: 'intruso@gesthor.test',
          contrasena: 'una frase muy segura',
        },
      },
      cabeceras: deLaApp(),
      desde: ipNueva(),
    });
    expect(r.estado).toBe(403);
  });

  it('la documentación OpenAPI no se publica en producción', async () => {
    for (const ruta of ['/api/docs', '/api/docs-json', '/api-json', '/docs']) {
      expect((await pedir('GET', ruta)).estado, ruta).toBe(404);
    }
  });
});

describe('entradas hostiles', () => {
  const entrar = (crudo: string) =>
    pedir('POST', '/api/v1/sesion', { crudo, cabeceras: deLaApp(), desde: ipNueva() });

  it('JSON roto, enorme, con campos de más o contaminación de prototipo: 4xx sin traza', async () => {
    const cuerpos = [
      '{"correo": ',
      JSON.stringify({ correo: 'a@b.co', contrasena: 'x'.repeat(2_000_000) }),
      JSON.stringify({ correo: 'a@b.co', contrasena: 'x', rol: 'dueno' }),
      '{"correo":"a@b.co","contrasena":"x","__proto__":{"admin":true}}',
      JSON.stringify({ correo: ['a@b.co'], contrasena: { $ne: '' } }),
    ];
    for (const crudo of cuerpos) {
      const r = await entrar(crudo);
      expect(r.estado, crudo.slice(0, 60)).toBeGreaterThanOrEqual(400);
      expect(r.estado).toBeLessThan(500);
      expect(r.texto).not.toMatch(/at \w+ \(|node_modules|\/dist\/|Error:/);
    }
  });

  it('inyección SQL en el correo: mismo 401 que un correo ajeno', async () => {
    for (const correo of [
      "' OR '1'='1",
      "a@b.co'; DROP TABLE plataforma.cuentas; --",
      'a@b.co\u0000',
    ]) {
      const r = await pedir('POST', '/api/v1/sesion', {
        cuerpo: { correo, contrasena: 'x' },
        cabeceras: deLaApp(),
        desde: ipNueva(),
      });
      expect(r.estado, correo).toBe(401);
    }
    // La cuenta sembrada sigue entrando: no se borró nada.
    await expect(entrarComo('hotelA')).resolves.toBeDefined();
  });
});
