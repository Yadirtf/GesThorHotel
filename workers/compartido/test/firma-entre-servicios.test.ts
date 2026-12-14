import { RegistroNoncesEnMemoria } from '@gesthor/firma-borde';
import { describe, expect, it } from 'vitest';
import { crearAppBase, crearClienteFirmado, exigirFirma } from '../src/index.js';
import { AHORA, RegistroEnMemoria, SECRETO } from './dobles.js';

/** Un Worker que exige firma, y un cliente firmado que le habla a través de app.request como fetch. */
function montar(secretos: readonly string[] = [SECRETO]) {
  const registro = new RegistroEnMemoria();
  const app = crearAppBase(registro);
  app.use(
    '/interno/*',
    exigirFirma({
      secretos: () => secretos,
      nonces: new RegistroNoncesEnMemoria(),
      registro,
      ahora: () => AHORA,
    }),
  );
  app.post('/interno/eco', async (c) => c.json({ recibido: await c.req.json() }));
  app.get('/interno/estado', (c) => c.json({ ok: true }));
  const fetchApp: typeof fetch = (entrada, init) =>
    Promise.resolve(app.request(new Request(entrada, init)));
  return { app, registro, fetchApp };
}

describe('cliente firmado contra un Worker que exige firma', () => {
  it('una petición firmada con el secreto compartido pasa, con y sin cuerpo', async () => {
    const { fetchApp } = montar();
    const cliente = crearClienteFirmado({
      origen: 'https://borde.test',
      secreto: SECRETO,
      fetch: fetchApp,
      ahora: () => AHORA,
    });
    expect(await cliente.solicitar('POST', '/interno/eco?x=1', { a: 1 })).toEqual({
      ok: true,
      valor: { estado: 200, cuerpo: { recibido: { a: 1 } } },
    });
    expect(await cliente.solicitar('GET', '/interno/estado')).toEqual({
      ok: true,
      valor: { estado: 200, cuerpo: { ok: true } },
    });
  });

  it('rechaza con 401 sin decir el motivo, y lo registra', async () => {
    const { app, registro } = montar();
    const r = await app.request('/interno/estado');
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({
      estado: 401,
      codigo: 'no-autorizado',
      mensaje: 'No autorizado.',
    });
    expect(registro.lineas[0]?.campos).toMatchObject({
      motivo: 'sin-firma',
      ruta: '/interno/estado',
    });
  });

  it('rechaza la repetición exacta de una petición firmada', async () => {
    const { app, registro } = montar();
    let capturada: Request | undefined;
    const espia: typeof fetch = (entrada, init) => {
      capturada = new Request(entrada, init);
      return Promise.resolve(app.request(capturada.clone()));
    };
    const cliente = crearClienteFirmado({
      origen: 'https://borde.test',
      secreto: SECRETO,
      fetch: espia,
      ahora: () => AHORA,
    });
    expect((await cliente.solicitar('POST', '/interno/eco', { a: 1 })).ok).toBe(true);
    if (!capturada) throw new Error('sin petición');
    const repetida = await app.request(capturada);
    expect(repetida.status).toBe(401);
    expect(registro.lineas.at(-1)?.campos).toMatchObject({ motivo: 'nonce-repetido' });
  });

  it('rechaza una firma con otro secreto y falla cerrado si el Worker no tiene secreto', async () => {
    const otro = crearClienteFirmado({
      origen: 'https://borde.test',
      secreto: 'o'.repeat(40),
      fetch: montar().fetchApp,
      ahora: () => AHORA,
    });
    expect(await otro.solicitar('GET', '/interno/estado')).toMatchObject({
      ok: true,
      valor: { estado: 401 },
    });
    const sinSecreto = crearClienteFirmado({
      origen: 'https://borde.test',
      secreto: SECRETO,
      fetch: montar([]).fetchApp,
      ahora: () => AHORA,
    });
    expect(await sinSecreto.solicitar('GET', '/interno/estado')).toMatchObject({
      ok: true,
      valor: { estado: 401 },
    });
  });

  it('una firma vieja (fuera de la ventana) no pasa', async () => {
    const { fetchApp } = montar();
    const cliente = crearClienteFirmado({
      origen: 'https://borde.test',
      secreto: SECRETO,
      fetch: fetchApp,
      ahora: () => AHORA - 600,
    });
    expect(await cliente.solicitar('GET', '/interno/estado')).toMatchObject({
      ok: true,
      valor: { estado: 401 },
    });
  });
});

describe('crearClienteFirmado ante fallas', () => {
  it('no firma con un secreto débil y no llama a la red', async () => {
    let llamado = false;
    const cliente = crearClienteFirmado({
      origen: 'https://nucleo.test',
      secreto: 'corto',
      fetch: () => {
        llamado = true;
        return Promise.resolve(new Response('{}'));
      },
    });
    expect(await cliente.solicitar('GET', '/x')).toEqual({ ok: false, error: 'no-se-pudo-firmar' });
    expect(llamado).toBe(false);
  });

  it('sin respuesta o con tiempo agotado devuelve sin-respuesta', async () => {
    const colgado: typeof fetch = (_, init) =>
      new Promise((_r, rechazar) =>
        init?.signal?.addEventListener('abort', () => {
          rechazar(new Error('abort'));
        }),
      );
    const cliente = crearClienteFirmado({
      origen: 'https://nucleo.test',
      secreto: SECRETO,
      fetch: colgado,
      tiempoMaximoMs: 20,
    });
    expect(await cliente.solicitar('GET', '/x')).toEqual({ ok: false, error: 'sin-respuesta' });
  });

  it('una respuesta que no es JSON devuelve respuesta-no-json', async () => {
    const cliente = crearClienteFirmado({
      origen: 'https://nucleo.test',
      secreto: SECRETO,
      fetch: () => Promise.resolve(new Response('<html>', { status: 502 })),
    });
    expect(await cliente.solicitar('GET', '/x')).toEqual({ ok: false, error: 'respuesta-no-json' });
  });

  it('no sigue redirecciones: la firma no viaja a otro sitio', async () => {
    let opciones: RequestInit | undefined;
    const cliente = crearClienteFirmado({
      origen: 'https://nucleo.test',
      secreto: SECRETO,
      fetch: (_, init) => {
        opciones = init;
        return Promise.resolve(new Response('{}'));
      },
    });
    await cliente.solicitar('GET', '/x');
    expect(opciones?.redirect).toBe('error');
  });
});
