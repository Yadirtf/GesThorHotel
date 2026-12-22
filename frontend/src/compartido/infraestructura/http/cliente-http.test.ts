import { afterEach, describe, expect, it, vi } from 'vitest';

import { z } from 'zod';

import { crearClienteHttp } from './cliente-http';

const URL_BASE = 'http://api.prueba.local';
const VIVO = '/api/v1/salud/vivo';
/** Igual al componente SaludVivo del contrato: el cliente exige esa igualdad. */
const esquemaVivo = z.object({ estado: z.literal('ok') });

function respuestaJson(cuerpo: unknown, estado = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('crearClienteHttp', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('hace GET a la URL base + ruta y devuelve el JSON validado', async () => {
    const fetchSimulado = vi
      .fn<typeof fetch>()
      .mockResolvedValue(respuestaJson({ estado: 'ok', ajeno: 'se descarta' }));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });

    await expect(cliente.obtener(VIVO, esquemaVivo)).resolves.toEqual({
      ok: true,
      valor: { estado: 'ok' },
    });
    expect(fetchSimulado).toHaveBeenCalledWith(
      `${URL_BASE}${VIVO}`,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('al leer, las cookies solo viajan si se piden', async () => {
    const fetchSimulado = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(respuestaJson({ estado: 'ok' })));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });
    await cliente.obtener(VIVO, esquemaVivo);
    await cliente.obtener(VIVO, esquemaVivo, { conCookie: true });
    expect(fetchSimulado.mock.calls.map(([, opciones]) => opciones?.credentials)).toEqual([
      'same-origin',
      'include',
    ]);
  });

  it('devuelve fallo de formato si el JSON no cumple el esquema del contrato', async () => {
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: vi.fn<typeof fetch>().mockResolvedValue(respuestaJson({ estado: 'otro' })),
    });

    await expect(cliente.obtener(VIVO, esquemaVivo)).resolves.toEqual({
      ok: false,
      error: { tipo: 'formato' },
    });
  });

  it('manda un id de petición distinto en cada llamada para cruzarlo con los logs', async () => {
    const fetchSimulado = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(respuestaJson({ estado: 'ok' })));
    const cliente = crearClienteHttp({ urlBase: URL_BASE, fetch: fetchSimulado });
    await cliente.obtener(VIVO, esquemaVivo);
    await cliente.obtener(VIVO, esquemaVivo);
    const ids = fetchSimulado.mock.calls.map(
      ([, opciones]) => (opciones?.headers as Record<string, string>)['X-Request-Id'],
    );
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[1]).not.toBe(ids[0]);
  });

  it('usa el fetch global cuando no se inyecta uno', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(respuestaJson({ estado: 'ok' })),
    );
    const cliente = crearClienteHttp({ urlBase: URL_BASE });

    await expect(cliente.obtener(VIVO, esquemaVivo)).resolves.toEqual({
      ok: true,
      valor: { estado: 'ok' },
    });
  });

  it('convierte un estado HTTP de error en fallo de respuesta con su cuerpo', async () => {
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: vi.fn<typeof fetch>().mockResolvedValue(respuestaJson({ estado: 'degradado' }, 503)),
    });

    await expect(cliente.obtener(VIVO, esquemaVivo)).resolves.toEqual({
      ok: false,
      error: { tipo: 'respuesta', estado: 503, cuerpo: { estado: 'degradado' } },
    });
  });

  it('deja el cuerpo indefinido si la respuesta de error no es JSON', async () => {
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: vi.fn<typeof fetch>().mockResolvedValue(new Response('Bad Gateway', { status: 502 })),
    });

    await expect(cliente.obtener(VIVO, esquemaVivo)).resolves.toEqual({
      ok: false,
      error: { tipo: 'respuesta', estado: 502, cuerpo: undefined },
    });
  });

  it('devuelve fallo de formato si el cuerpo no es JSON', async () => {
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>')),
    });

    await expect(cliente.obtener(VIVO, esquemaVivo)).resolves.toEqual({
      ok: false,
      error: { tipo: 'formato' },
    });
  });

  it('devuelve fallo de red si fetch rechaza', async () => {
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      fetch: vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
    });

    await expect(cliente.obtener(VIVO, esquemaVivo)).resolves.toEqual({
      ok: false,
      error: { tipo: 'red' },
    });
  });

  it('aborta y devuelve tiempo agotado cuando se supera el límite', async () => {
    vi.useFakeTimers();
    const fetchQueNoResponde = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise<Response>((_resolver, rechazar) => {
          init?.signal?.addEventListener('abort', () => {
            rechazar(new DOMException('Abortado', 'AbortError'));
          });
        }),
    );
    const cliente = crearClienteHttp({
      urlBase: URL_BASE,
      tiempoLimiteMs: 50,
      fetch: fetchQueNoResponde,
    });

    const promesa = cliente.obtener(VIVO, esquemaVivo);
    await vi.advanceTimersByTimeAsync(50);

    await expect(promesa).resolves.toEqual({
      ok: false,
      error: { tipo: 'tiempo-agotado', tiempoLimiteMs: 50 },
    });
  });
});
