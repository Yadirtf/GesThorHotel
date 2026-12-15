import { describe, expect, it } from 'vitest';

import { leerEntorno } from './entorno';

describe('leerEntorno', () => {
  it('acepta una URL válida y le quita la barra final', () => {
    expect(leerEntorno({ VITE_API_URL: 'https://api.ejemplo.co/' })).toEqual({
      ok: true,
      valor: {
        urlApi: 'https://api.ejemplo.co',
        dsnSentry: undefined,
        sitioTurnstile: undefined,
        nombre: 'production',
      },
    });
  });

  it('lee el DSN de Sentry y el modo, y trata el DSN vacío como ausente', () => {
    const dsn = 'https://clave@o1.ingest.us.sentry.io/2';
    expect(
      leerEntorno({ VITE_API_URL: 'https://a.co', VITE_SENTRY_DSN: dsn, MODE: 'development' }),
    ).toEqual({
      ok: true,
      valor: {
        urlApi: 'https://a.co',
        dsnSentry: dsn,
        sitioTurnstile: undefined,
        nombre: 'development',
      },
    });
    const vacio = leerEntorno({ VITE_API_URL: 'https://a.co', VITE_SENTRY_DSN: '' });
    expect(vacio.ok && vacio.valor.dsnSentry).toBeUndefined();
  });

  it('rechaza un DSN de Sentry sin https', () => {
    const resultado = leerEntorno({
      VITE_API_URL: 'https://a.co',
      VITE_SENTRY_DSN: 'http://x@y/1',
    });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.error).toMatch(/VITE_SENTRY_DSN/);
  });

  it('explica con claridad cuando falta VITE_API_URL', () => {
    const resultado = leerEntorno({});
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.error).toMatch(/VITE_API_URL/);
  });

  it('rechaza protocolos que no son http(s)', () => {
    const resultado = leerEntorno({ VITE_API_URL: 'ftp://api.ejemplo.co' });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.error).toMatch(/URL http\(s\) válida/);
  });

  it('lee la clave pública de Turnstile y rechaza una con caracteres raros', () => {
    const conSitio = leerEntorno({
      VITE_API_URL: 'https://a.co',
      VITE_TURNSTILE_SITIO: '0x4AAAAAAAprueba',
    });
    expect(conSitio.ok && conSitio.valor.sitioTurnstile).toBe('0x4AAAAAAAprueba');
    const vacio = leerEntorno({ VITE_API_URL: 'https://a.co', VITE_TURNSTILE_SITIO: '' });
    expect(vacio.ok && vacio.valor.sitioTurnstile).toBeUndefined();
    expect(leerEntorno({ VITE_API_URL: 'https://a.co', VITE_TURNSTILE_SITIO: '<script>' }).ok).toBe(
      false,
    );
  });
});
