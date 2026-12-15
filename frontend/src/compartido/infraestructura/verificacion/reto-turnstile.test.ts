import { describe, expect, it, vi } from 'vitest';

import { crearRetoTurnstile, URL_SCRIPT_TURNSTILE, type ApiTurnstile } from './reto-turnstile';

const eventos = () => ({ alResolver: vi.fn(), alPerder: vi.fn() });

const apiFalsa = () => {
  const api = {
    render: vi.fn<ApiTurnstile['render']>(() => 'w1'),
    remove: vi.fn<ApiTurnstile['remove']>(),
  };
  return api;
};

describe('crearRetoTurnstile', () => {
  it('sin clave de sitio no hay reto', () => {
    expect(crearRetoTurnstile(undefined)).toBeNull();
    expect(crearRetoTurnstile('')).toBeNull();
  });

  it('pinta el widget con la clave, la acción y en español, y lo quita al desmontar', async () => {
    const api = apiFalsa();
    const reto = crearRetoTurnstile('0x4AAAA', () => Promise.resolve(api));
    const contenedor = document.createElement('div');
    const ev = eventos();
    const quitar = reto?.montar(contenedor, 'registro', ev);
    await vi.waitFor(() => {
      expect(api.render).toHaveBeenCalled();
    });
    const opciones = api.render.mock.calls[0]?.[1];
    expect(opciones).toMatchObject({ sitekey: '0x4AAAA', action: 'registro', language: 'es' });
    opciones?.callback('token-1');
    opciones?.['expired-callback']();
    opciones?.['error-callback']();
    expect(ev.alResolver).toHaveBeenCalledWith('token-1');
    expect(ev.alPerder).toHaveBeenCalledTimes(2);
    quitar?.();
    await vi.waitFor(() => {
      expect(api.remove).toHaveBeenCalledWith('w1');
    });
  });

  it('si se desmonta antes de cargar no pinta nada; si el script falla, avisa', async () => {
    const api = apiFalsa();
    const reto = crearRetoTurnstile('0x4AAAA', () => Promise.resolve(api));
    reto?.montar(document.createElement('div'), 'sesion', eventos())();
    await Promise.resolve();
    expect(api.render).not.toHaveBeenCalled();
    const ev = eventos();
    crearRetoTurnstile('0x4AAAA', () => Promise.reject(new Error('x')))?.montar(
      document.createElement('div'),
      'sesion',
      ev,
    );
    await vi.waitFor(() => {
      expect(ev.alPerder).toHaveBeenCalled();
    });
  });

  it('carga el script oficial una sola vez, aunque haya dos formularios', async () => {
    const reto = crearRetoTurnstile('0x4AAAA');
    reto?.montar(document.createElement('div'), 'registro', eventos());
    reto?.montar(document.createElement('div'), 'registro', eventos());
    const scripts = document.head.querySelectorAll(`script[src="${URL_SCRIPT_TURNSTILE}"]`);
    expect(scripts).toHaveLength(1);
    const api = apiFalsa();
    (globalThis as { turnstile?: ApiTurnstile }).turnstile = api;
    scripts[0]?.dispatchEvent(new Event('load'));
    await vi.waitFor(() => {
      expect(api.render).toHaveBeenCalledTimes(2);
    });
  });
});
