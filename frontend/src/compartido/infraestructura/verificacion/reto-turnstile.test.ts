import { describe, expect, it, vi } from 'vitest';

import {
  cargadorDeScript,
  causaDeRechazo,
  crearRetoTurnstile,
  URL_SCRIPT_TURNSTILE,
  type ApiTurnstile,
} from './reto-turnstile';

const eventos = () => ({ alResolver: vi.fn(), alPerder: vi.fn(), alFallar: vi.fn() });
const claro = (accion: 'registro' | 'sesion') => ({ accion, tema: 'claro' as const });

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
    const quitar = reto?.montar(contenedor, { accion: 'registro', tema: 'oscuro' }, ev);
    await vi.waitFor(() => {
      expect(api.render).toHaveBeenCalled();
    });
    const opciones = api.render.mock.calls[0]?.[1];
    expect(opciones).toMatchObject({
      sitekey: '0x4AAAA',
      action: 'registro',
      language: 'es',
      theme: 'dark',
      size: 'flexible',
    });
    opciones?.callback('token-1');
    opciones?.['expired-callback']();
    expect(opciones?.['error-callback']('300010')).toBe(true);
    expect(ev.alResolver).toHaveBeenCalledWith('token-1');
    expect(ev.alPerder).toHaveBeenCalledTimes(1);
    expect(ev.alFallar).toHaveBeenCalledExactlyOnceWith({
      tipo: 'rechazo',
      causa: 'navegador',
      codigo: '300010',
    });
    quitar?.();
    await vi.waitFor(() => {
      expect(api.remove).toHaveBeenCalledWith('w1');
    });
  });

  it('si se desmonta antes de cargar no pinta nada; si el script falla, avisa', async () => {
    const api = apiFalsa();
    const reto = crearRetoTurnstile('0x4AAAA', () => Promise.resolve(api));
    reto?.montar(document.createElement('div'), claro('sesion'), eventos())();
    await Promise.resolve();
    expect(api.render).not.toHaveBeenCalled();
    const ev = eventos();
    crearRetoTurnstile('0x4AAAA', () => Promise.reject(new Error('x')))?.montar(
      document.createElement('div'),
      claro('sesion'),
      ev,
    );
    await vi.waitFor(() => {
      expect(ev.alFallar).toHaveBeenCalledWith({ tipo: 'carga' });
    });
  });

  it('carga el script oficial una sola vez, aunque haya dos formularios', async () => {
    const reto = crearRetoTurnstile('0x4AAAA');
    reto?.montar(document.createElement('div'), claro('registro'), eventos());
    reto?.montar(document.createElement('div'), claro('registro'), eventos());
    const scripts = document.head.querySelectorAll(`script[src="${URL_SCRIPT_TURNSTILE}"]`);
    expect(scripts).toHaveLength(1);
    const api = apiFalsa();
    (globalThis as { turnstile?: ApiTurnstile }).turnstile = api;
    scripts[0]?.dispatchEvent(new Event('load'));
    await vi.waitFor(() => {
      expect(api.render).toHaveBeenCalledTimes(2);
    });
  });

  it('si el script no responde a tiempo lo quita y deja pedirlo de nuevo', async () => {
    vi.useFakeTimers();
    try {
      const cargar = cargadorDeScript(document, 1_000);
      const primera = cargar().catch((e: unknown) => e);
      const script = document.head.querySelector(
        `script[src="${URL_SCRIPT_TURNSTILE}"]:last-child`,
      );
      await vi.advanceTimersByTimeAsync(1_001);
      expect(await primera).toBeInstanceOf(Error);
      expect(script?.isConnected).toBe(false);
      const segunda = cargar().catch((e: unknown) => e);
      const otro = document.head.querySelector(`script[src="${URL_SCRIPT_TURNSTILE}"]:last-child`);
      expect(otro).not.toBe(script);
      otro?.dispatchEvent(new Event('error'));
      expect(await segunda).toBeInstanceOf(Error);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['300010', 'navegador'],
    ['600010', 'navegador'],
    ['200100', 'reloj'],
    ['110200', 'nuestra'],
    ['400020', 'nuestra'],
    [undefined, 'nuestra'],
  ] as const)('clasifica el código %s como causa %s', (codigo, causa) => {
    expect(causaDeRechazo(codigo)).toBe(causa);
  });
});
