import { readFileSync } from 'node:fs';
import { describe, expect, inject, it } from 'vitest';
import {
  RUTA_ACTIVAR,
  RUTA_VERIFICAR,
  SIN_TRAZA,
  administradoraInscrita,
  codigoApp,
  cuentaNueva,
  desafioDe,
  desdeBase32,
  entrarCon,
  olvidarPaso,
  verificar,
} from './apoyo-segundo-factor';
import { deLaApp, ipNueva, pedir, type Respuesta } from './cliente';

/** Superficie de las rutas nuevas (#62): cuerpos hostiles, CSRF, CORS, límites y lo que queda en el registro. */
const RUTAS = [RUTA_VERIFICAR, RUTA_ACTIVAR];
const DESAFIO = 'A'.repeat(43);
const sinFuga = (r: Respuesta, etiqueta: string) => {
  expect(r.estado, etiqueta).toBeLessThan(500);
  expect(r.texto, etiqueta).not.toMatch(SIN_TRAZA);
  expect(r.refresh, etiqueta).toBeNull();
  expect(r.json?.tokenAcceso, etiqueta).toBeUndefined();
};

describe('cuerpos hostiles', () => {
  it('ambas rutas rechazan con 400 tipos cambiados, campos de más y desafíos mal formados', async () => {
    const malos: unknown[] = [
      {},
      { desafio: DESAFIO },
      { desafio: DESAFIO, codigo: 123456 },
      { desafio: DESAFIO, codigo: ['123456'] },
      { desafio: DESAFIO, codigo: { $gt: '' } },
      { desafio: DESAFIO, codigo: null },
      { desafio: DESAFIO, codigo: '' },
      { desafio: DESAFIO, codigo: '1'.repeat(21) },
      { desafio: DESAFIO.slice(1), codigo: '123456' },
      { desafio: `${DESAFIO}A`, codigo: '123456' },
      { desafio: "' OR 1=1 --".padEnd(43, ' '), codigo: '123456' },
      { desafio: 'ñ'.repeat(43), codigo: '123456' },
      { desafio: 12345, codigo: '123456' },
      { desafio: DESAFIO, codigo: '123456', empresaId: inject('entorno').hotelB.empresaId },
      { desafio: DESAFIO, codigo: '123456', cuentaId: inject('entorno').hotelB.miembroId },
      { desafio: DESAFIO, codigo: '123456', secreto: 'JBSWY3DPEHPK3PXP' },
      { desafio: DESAFIO, codigo: '123456', tipo: 'inscribir' },
      [DESAFIO, '123456'],
      'texto',
    ];
    for (const ruta of RUTAS) {
      for (const cuerpo of malos) {
        const r = await pedir('POST', ruta, { cuerpo, cabeceras: deLaApp(), desde: ipNueva() });
        expect(r.estado, `${ruta} ${JSON.stringify(cuerpo)}`).toBe(400);
        sinFuga(r, ruta);
      }
    }
  });

  it('verificar: los dos códigos a la vez, ninguno, o el de recuperación hostil, nunca un 500', async () => {
    const casos: [unknown, number][] = [
      [{ desafio: DESAFIO, codigo: '123456', codigoRecuperacion: 'ABCD-EFGH-JKMN-PQRS' }, 400],
      [{ desafio: DESAFIO, codigoRecuperacion: '' }, 400],
      [{ desafio: DESAFIO, codigoRecuperacion: 'A'.repeat(41) }, 400],
      [{ desafio: DESAFIO, codigoRecuperacion: 12 }, 400],
      [{ desafio: DESAFIO, codigoRecuperacion: "' OR '1'='1' --" }, 401],
      [{ desafio: DESAFIO, codigoRecuperacion: '𝟘𝟙𝟚𝟛-𝟜𝟝𝟞𝟟' }, 401],
      [{ desafio: DESAFIO, codigoRecuperacion: '\u0000'.repeat(16) }, 401],
      [{ desafio: DESAFIO, codigo: '١٢٣٤٥٦' }, 401],
      [{ desafio: DESAFIO, codigo: '１２３４５６' }, 401],
    ];
    for (const [cuerpo, estado] of casos) {
      const r = await verificar(cuerpo);
      expect(r.estado, JSON.stringify(cuerpo)).toBe(estado);
      sinFuga(r, JSON.stringify(cuerpo));
    }
  });

  it('JSON roto, enorme, con __proto__ o constructor: 400 o 413 sin traza', async () => {
    const crudos = [
      '{"desafio":',
      `{"desafio":"${DESAFIO}","codigo":"123456","__proto__":{"esDueno":true}}`,
      `{"desafio":"${DESAFIO}","codigo":"123456","constructor":{"prototype":{"x":1}}}`,
      `{"desafio":"${DESAFIO}","codigo":"${'9'.repeat(2_000_000)}"}`,
    ];
    for (const ruta of RUTAS) {
      for (const crudo of crudos) {
        const r = await pedir('POST', ruta, { crudo, cabeceras: deLaApp(), desde: ipNueva() });
        expect([400, 413], `${ruta} ${crudo.slice(0, 60)}`).toContain(r.estado);
        sinFuga(r, ruta);
      }
    }
  });

  it('el código con espacios o guion (como se copia) vale; con letras, no', async () => {
    const c = await administradoraInscrita();
    await olvidarPaso(c.cuentaId);
    const { desafio } = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
    const codigo = codigoApp(c.secreto, 1);
    expect(
      (await verificar({ desafio, codigo: `${codigo.slice(0, 3)}x${codigo.slice(3)}` })).estado,
    ).toBe(401);
    expect(
      (await verificar({ desafio, codigo: ` ${codigo.slice(0, 3)}-${codigo.slice(3)} ` })).estado,
    ).toBe(200);
  });
});

describe('CSRF, CORS y límites', () => {
  it('las dos rutas exigen el origen exacto y la cabecera anti-CSRF', async () => {
    const malos: Record<string, string>[] = [
      {},
      { Origin: inject('entorno').origen },
      { 'X-Gesthor-Csrf': '1' },
      { Origin: 'https://app.ataque.test.evil.co', 'X-Gesthor-Csrf': '1' },
      { Origin: 'null', 'X-Gesthor-Csrf': '1' },
      { Origin: 'http://app.ataque.test', 'X-Gesthor-Csrf': '1' },
    ];
    for (const ruta of RUTAS) {
      for (const cabeceras of malos) {
        const r = await pedir('POST', ruta, {
          cuerpo: { desafio: DESAFIO, codigo: '123456' },
          cabeceras,
          desde: ipNueva(),
        });
        expect(r.estado, `${ruta} ${JSON.stringify(cabeceras)}`).toBe(403);
      }
    }
  });

  it('CORS no se abre a otro origen y las cabeceras de seguridad están', async () => {
    for (const ruta of RUTAS) {
      const previa = await pedir('OPTIONS', ruta, {
        cabeceras: {
          Origin: 'https://evil.example',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'content-type,x-gesthor-csrf',
        },
        desde: ipNueva(),
      });
      expect(previa.cabeceras['access-control-allow-origin']).toBeUndefined();
      const r = await verificar({ desafio: DESAFIO, codigo: '123456' });
      expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
      expect(r.cabeceras['x-powered-by']).toBeUndefined();
    }
  });

  it('el limitador corta una ráfaga desde la misma IP (10 por minuto)', async () => {
    for (const ruta of RUTAS) {
      const desde = ipNueva();
      const estados: number[] = [];
      for (let i = 0; i < 12; i += 1) {
        const cuerpo = { desafio: DESAFIO, codigo: '123456' };
        estados.push((await pedir('POST', ruta, { cuerpo, cabeceras: deLaApp(), desde })).estado);
      }
      expect(estados.slice(0, 10).every((e) => e === 401)).toBe(true);
      expect(estados.slice(10)).toEqual([429, 429]);
    }
  });
});

describe('registro de la API', () => {
  it('nunca guarda el secreto, los códigos de recuperación ni el desafío', async () => {
    const c = await cuentaNueva('administrador');
    const r = await entrarCon(c.usuario, c.contrasena);
    const paso = desafioDe(r, 'inscribir-segundo-factor');
    const secreto = desdeBase32(paso.secreto ?? '');
    await verificar({ desafio: paso.desafio, codigo: '000000' });
    const ok = await pedir('POST', RUTA_ACTIVAR, {
      cuerpo: { desafio: paso.desafio, codigo: codigoApp(secreto) },
      cabeceras: deLaApp(),
      desde: ipNueva(),
    });
    expect(ok.estado).toBe(200);
    const registro = readFileSync(inject('entorno').registro, 'utf8');
    const prohibidos = [
      paso.secreto ?? '',
      secreto.toString('hex'),
      secreto.toString('base64'),
      paso.desafio,
      ...(ok.json?.codigosRecuperacion as string[]),
      ok.refresh ?? '',
      ok.json?.tokenAcceso as string,
    ];
    for (const p of prohibidos)
      expect(p.length > 8 && registro.includes(p), p.slice(0, 6)).toBe(false);
  });
});
