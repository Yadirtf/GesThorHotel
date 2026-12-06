import { describe, expect, it, vi } from 'vitest';

import { crearClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import { crearRepositorioEstadoServicioHttp } from './repositorio-estado-servicio-http';

const URL_BASE = 'http://api.prueba.local';

const cuerpoValido = {
  estado: 'ok',
  version: '0.1.0',
  dependencias: [{ nombre: 'base-de-datos', estado: 'ok' }],
  fecha: '2026-12-06T12:00:00.000Z',
};

function repositorioCon(fetchSimulado: typeof fetch, tiempoLimiteMs = 1_000) {
  return crearRepositorioEstadoServicioHttp(
    crearClienteHttp({ urlBase: URL_BASE, tiempoLimiteMs, fetch: fetchSimulado }),
  );
}

const responderJson = (cuerpo: unknown, estado = 200) =>
  vi.fn<typeof fetch>().mockResolvedValue(Response.json(cuerpo, { status: estado }));

describe('repositorioEstadoServicioHttp', () => {
  it('consulta /api/v1/salud y convierte la respuesta válida al dominio', async () => {
    const fetchSimulado = responderJson(cuerpoValido);

    const resultado = await repositorioCon(fetchSimulado).obtener();

    expect(fetchSimulado).toHaveBeenCalledWith(`${URL_BASE}/api/v1/salud`, expect.anything());
    expect(resultado).toEqual({
      ok: true,
      valor: { ...cuerpoValido, fecha: new Date('2026-12-06T12:00:00.000Z') },
    });
  });

  it('acepta un 503 cuyo cuerpo es un estado de salud válido (degradado)', async () => {
    const resultado = await repositorioCon(
      responderJson({ ...cuerpoValido, estado: 'degradado' }, 503),
    ).obtener();

    expect(resultado.ok && resultado.valor.estado).toBe('degradado');
  });

  it.each([
    ['estado desconocido', { ...cuerpoValido, estado: 'perfecto' }],
    ['fecha no ISO', { ...cuerpoValido, fecha: 'ayer' }],
    ['dependencias ausentes', { estado: 'ok', version: '1', fecha: cuerpoValido.fecha }],
  ])('rechaza una respuesta inválida: %s', async (_caso, cuerpo) => {
    const resultado = await repositorioCon(responderJson(cuerpo)).obtener();

    expect(resultado).toMatchObject({ ok: false, error: { codigo: 'respuesta-invalida' } });
  });

  it('rechaza un cuerpo que no es JSON', async () => {
    const resultado = await repositorioCon(
      vi.fn<typeof fetch>().mockResolvedValue(new Response('<html></html>')),
    ).obtener();

    expect(resultado).toMatchObject({ ok: false, error: { codigo: 'respuesta-invalida' } });
  });

  it('informa un error del servicio cuando el estado HTTP falla sin cuerpo válido', async () => {
    const resultado = await repositorioCon(responderJson({ mensaje: 'fallo' }, 500)).obtener();

    expect(resultado).toMatchObject({
      ok: false,
      error: { codigo: 'servicio-con-error', mensaje: expect.stringContaining('500') as string },
    });
  });

  it('informa servicio inalcanzable cuando la red está caída', async () => {
    const resultado = await repositorioCon(
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
    ).obtener();

    expect(resultado).toMatchObject({ ok: false, error: { codigo: 'servicio-inalcanzable' } });
  });

  it('informa tiempo agotado cuando la API no responde a tiempo', async () => {
    vi.useFakeTimers();
    const fetchLento = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise<Response>((_resolver, rechazar) => {
          init?.signal?.addEventListener('abort', () => {
            rechazar(new DOMException('Abortado', 'AbortError'));
          });
        }),
    );

    const promesa = repositorioCon(fetchLento, 20).obtener();
    await vi.advanceTimersByTimeAsync(20);
    vi.useRealTimers();

    await expect(promesa).resolves.toMatchObject({
      ok: false,
      error: { codigo: 'servicio-inalcanzable', mensaje: expect.stringMatching(/tardó/) as string },
    });
  });
});
