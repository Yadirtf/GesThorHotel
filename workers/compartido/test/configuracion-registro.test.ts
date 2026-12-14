import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearRegistroConsola, leerOrigenNucleo, leerSecreto } from '../src/index.js';

describe('leerOrigenNucleo', () => {
  it.each([
    ['https://gesthor-api.onrender.com', 'https://gesthor-api.onrender.com'],
    ['https://gesthor-api.onrender.com/', 'https://gesthor-api.onrender.com'],
    ['http://localhost:3000', 'http://localhost:3000'],
    ['http://127.0.0.1:3000/', 'http://127.0.0.1:3000'],
  ])('acepta %s', (valor, origen) => {
    expect(leerOrigenNucleo(valor)).toEqual({ ok: true, valor: origen });
  });

  it.each([
    undefined,
    '',
    'no es url',
    'http://gesthor-api.onrender.com',
    'https://usuario:clave@gesthor-api.onrender.com',
    'https://gesthor-api.onrender.com/api',
    'https://gesthor-api.onrender.com?x=1',
    'https://gesthor-api.onrender.com#x',
    'ftp://gesthor-api.onrender.com',
  ])('rechaza %j', (valor) => {
    expect(leerOrigenNucleo(valor)).toEqual({ ok: false, error: 'origen-invalido' });
  });
});

describe('leerSecreto', () => {
  it('exige al menos 32 bytes', () => {
    expect(leerSecreto('x'.repeat(32)).ok).toBe(true);
    expect(leerSecreto('x'.repeat(31))).toEqual({ ok: false, error: 'secreto-debil' });
    expect(leerSecreto(undefined)).toEqual({ ok: false, error: 'secreto-debil' });
  });
});

describe('crearRegistroConsola', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('escribe una línea JSON por evento; los errores van a console.error', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const registro = crearRegistroConsola('salud-borde');
    registro.escribir('info', 'hola', { a: 1 });
    registro.escribir('error', 'falla');
    expect(JSON.parse(String(log.mock.calls[0]?.[0]))).toEqual({
      a: 1,
      nivel: 'info',
      servicio: 'salud-borde',
      mensaje: 'hola',
    });
    expect(JSON.parse(String(error.mock.calls[0]?.[0]))).toMatchObject({
      nivel: 'error',
      mensaje: 'falla',
    });
  });

  it('los campos no pueden suplantar el nivel, el servicio ni el mensaje', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    crearRegistroConsola('s').escribir('info', 'real', {
      nivel: 'error',
      mensaje: 'falso',
      servicio: 'otro',
    });
    expect(JSON.parse(String(log.mock.calls[0]?.[0]))).toEqual({
      nivel: 'info',
      servicio: 's',
      mensaje: 'real',
    });
  });
});
