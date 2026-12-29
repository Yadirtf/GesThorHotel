import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { crearCelularNavegador } from './celular-navegador';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1';
const medios = (...verdaderos: string[]) => {
  vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: verdaderos.includes(consulta) }));
};
const ofrecer = () => {
  const evento = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn().mockResolvedValue(undefined),
  });
  window.dispatchEvent(evento);
  return evento;
};

describe('Poner la app en el celular (#104)', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    medios('(pointer: coarse)');
  });
  afterEach(() => {
    globalThis.localStorage.clear();
  });

  it('solo se ofrece si el navegador puede, y una vez', async () => {
    const celular = crearCelularNavegador();
    const alCambiar = vi.fn();
    const dejar = celular.suscribir(alCambiar);
    expect(celular.comoInstalar()).toBeNull();
    const oferta = ofrecer();
    expect(oferta.defaultPrevented).toBe(true);
    expect(celular.comoInstalar()).toBe('boton');
    await celular.instalar();
    expect(oferta.prompt).toHaveBeenCalledOnce();
    expect(celular.comoInstalar()).toBeNull();
    expect(alCambiar).toHaveBeenCalledTimes(2);
    dejar();
    ofrecer();
    expect(alCambiar).toHaveBeenCalledTimes(2);
  });

  it('en un computador no, y ya instalada tampoco', () => {
    medios();
    const celular = crearCelularNavegador();
    ofrecer();
    expect(celular.comoInstalar()).toBeNull();
    medios('(pointer: coarse)', '(display-mode: standalone)');
    expect(celular.comoInstalar()).toBeNull();
    medios('(pointer: coarse)');
    expect(celular.comoInstalar()).toBe('boton');
    window.dispatchEvent(new Event('appinstalled'));
    expect(celular.comoInstalar()).toBeNull();
  });

  it('«Ahora no» se recuerda en este celular', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    const celular = crearCelularNavegador();
    expect(celular.comoInstalar()).toBe('iphone');
    celular.ahoraNo();
    expect(celular.comoInstalar()).toBeNull();
    expect(crearCelularNavegador().comoInstalar()).toBeNull();
  });

  it('registra el trabajador solo en la app publicada, y si no se puede no pasa nada', async () => {
    const register = vi.fn().mockRejectedValue(new Error('sin red'));
    vi.stubGlobal('navigator', { serviceWorker: { register } });
    crearCelularNavegador(false).prepararSinSenal();
    expect(register).not.toHaveBeenCalled();
    crearCelularNavegador(true).prepararSinSenal();
    await Promise.resolve();
    expect(register).toHaveBeenCalledWith('/sw.js', { updateViaCache: 'none' });
    vi.stubGlobal('navigator', {});
    expect(() => {
      crearCelularNavegador(true).prepararSinSenal();
    }).not.toThrow();
  });
});
