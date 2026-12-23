import { CABECERA_FIRMA, RegistroNoncesEnMemoria, verificarPeticion } from '@gesthor/firma-borde';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { crearClienteFirmado } from '../src/index.js';
import { AHORA, SECRETO } from './dobles.js';

const ORIGEN = 'https://nucleo.test';

/** Núcleo de mentira que verifica igual que FirmaBordeGuard: destino nucleo, solo salud-borde. */
function nucleoFalso(llave = SECRETO) {
  const nonces = new RegistroNoncesEnMemoria();
  const app = new Hono();
  app.all('*', async (c) => {
    const url = new URL(c.req.url);
    const r = await verificarPeticion(
      {
        metodo: c.req.method,
        ruta: url.pathname + url.search,
        cuerpo: new Uint8Array(await c.req.arrayBuffer()),
      },
      {
        destino: 'nucleo',
        llavesDe: (emisor) => (emisor === 'salud-borde' ? [llave] : []),
        cabecera: c.req.header(CABECERA_FIRMA),
        ahora: AHORA,
      },
    );
    if (
      !r.ok ||
      !(await nonces.registrarSiNuevo(`${r.valor.emisor}:${r.valor.nonce}`, r.valor.venceEn, AHORA))
    ) {
      return c.json({ motivo: r.ok ? 'nonce-repetido' : r.error }, 401);
    }
    return c.json({
      emisor: r.valor.emisor,
      ruta: url.pathname + url.search,
      cuerpo: await c.req.text(),
    });
  });
  const enviadas: Request[] = [];
  const fetchNucleo: typeof fetch = (entrada, init) => {
    const peticion = new Request(entrada, init);
    enviadas.push(peticion.clone());
    return Promise.resolve(app.request(peticion));
  };
  return { app, fetchNucleo, enviadas };
}

const cliente = (
  fetchNucleo: typeof fetch,
  extra: Partial<Parameters<typeof crearClienteFirmado>[0]> = {},
) =>
  crearClienteFirmado({
    origen: ORIGEN,
    secreto: SECRETO,
    emisor: 'salud-borde',
    fetch: fetchNucleo,
    ahora: () => AHORA,
    ...extra,
  });

describe('crearClienteFirmado contra un núcleo que verifica', () => {
  it('firma GET y POST con su identidad y el núcleo los acepta', async () => {
    const { fetchNucleo } = nucleoFalso();
    expect(await cliente(fetchNucleo).solicitar('GET', '/api/v1/salud/borde')).toEqual({
      ok: true,
      valor: {
        estado: 200,
        cuerpo: { emisor: 'salud-borde', ruta: '/api/v1/salud/borde', cuerpo: '' },
      },
    });
    const post = await cliente(fetchNucleo).solicitar('POST', '/api/v1/x', {
      monto: '1999.99',
      nota: 'ñandú',
    });
    expect(post).toMatchObject({
      ok: true,
      valor: { estado: 200, cuerpo: { cuerpo: '{"monto":"1999.99","nota":"ñandú"}' } },
    });
  });

  it('firma la URL que de verdad viaja, aunque new URL codifique la query', async () => {
    const { fetchNucleo } = nucleoFalso();
    const r = await cliente(fetchNucleo).solicitar('GET', "/api/v1/salud/borde?q='a b'");
    expect(r).toMatchObject({
      ok: true,
      valor: { estado: 200, cuerpo: { ruta: '/api/v1/salud/borde?q=%27a%20b%27' } },
    });
  });

  it('con otra llave o como otro emisor el núcleo responde 401', async () => {
    const { fetchNucleo } = nucleoFalso();
    expect(
      await cliente(fetchNucleo, { secreto: 'o'.repeat(40) }).solicitar('GET', '/x'),
    ).toMatchObject({ ok: true, valor: { estado: 401 } });
    expect(await cliente(fetchNucleo, { emisor: 'cobros' }).solicitar('GET', '/x')).toMatchObject({
      ok: true,
      valor: { estado: 401 },
    });
  });

  it('la repetición exacta de una petición firmada se rechaza', async () => {
    const { app, fetchNucleo, enviadas } = nucleoFalso();
    await cliente(fetchNucleo).solicitar('GET', '/x');
    const repetida = enviadas[0];
    if (!repetida) throw new Error('sin petición');
    expect((await app.request(repetida)).status).toBe(401);
  });

  it.each(['//evil.test/robar', 'https://evil.test/x', '/\\evil.test/x'])(
    'nunca sale del núcleo: %s',
    async (ruta) => {
      const { fetchNucleo, enviadas } = nucleoFalso();
      expect(await cliente(fetchNucleo).solicitar('GET', ruta)).toEqual({
        ok: false,
        error: 'ruta-fuera-del-nucleo',
      });
      expect(enviadas).toHaveLength(0);
    },
  );
});

describe('crearClienteFirmado ante fallas', () => {
  it('no firma con un secreto débil y no llama a la red', async () => {
    const { fetchNucleo, enviadas } = nucleoFalso();
    expect(await cliente(fetchNucleo, { secreto: 'corto' }).solicitar('GET', '/x')).toEqual({
      ok: false,
      error: 'no-se-pudo-firmar',
    });
    expect(enviadas).toHaveLength(0);
  });

  it('sin respuesta o con tiempo agotado devuelve sin-respuesta', async () => {
    const colgado: typeof fetch = (_, init) =>
      new Promise((_r, rechazar) =>
        init?.signal?.addEventListener('abort', () => {
          rechazar(new Error('abort'));
        }),
      );
    expect(await cliente(colgado, { tiempoMaximoMs: 20 }).solicitar('GET', '/x')).toEqual({
      ok: false,
      error: 'sin-respuesta',
    });
  });

  it('una respuesta que no es JSON devuelve respuesta-no-json', async () => {
    const html: typeof fetch = () => Promise.resolve(new Response('<html>', { status: 502 }));
    expect(await cliente(html).solicitar('GET', '/x')).toEqual({
      ok: false,
      error: 'respuesta-no-json',
    });
  });

  it('no sigue redirecciones: la firma no viaja a otro sitio', async () => {
    let opciones: RequestInit | undefined;
    const espia: typeof fetch = (_, init) => {
      opciones = init;
      return Promise.resolve(Response.json({}));
    };
    await cliente(espia).solicitar('GET', '/x');
    expect(opciones?.redirect).toBe('manual');
  });

  it('usa el fetch global y el reloj real si no se inyectan', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = () => Promise.resolve(Response.json({ ok: true }));
    try {
      const r = await crearClienteFirmado({
        origen: ORIGEN,
        secreto: SECRETO,
        emisor: 'salud-borde',
      }).solicitar('GET', '/x');
      expect(r).toEqual({ ok: true, valor: { estado: 200, cuerpo: { ok: true } } });
    } finally {
      globalThis.fetch = original;
    }
  });
});
