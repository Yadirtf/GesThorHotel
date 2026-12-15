import { describe, expect, it } from 'vitest';

import { esperaParaRenovar } from './sesion';
import { validarEntrada } from './validar-entrada';

const T0 = new Date('2026-12-15T12:00:00Z');
const en = (ms: number) => new Date(T0.getTime() + ms);

describe('esperaParaRenovar', () => {
  it('renueva un minuto antes de que venza el token de 10 minutos', () => {
    expect(esperaParaRenovar(en(10 * 60_000), T0)).toBe(9 * 60_000);
  });

  it('si ya casi venció (o venció) espera solo 5 segundos', () => {
    expect(esperaParaRenovar(en(30_000), T0)).toBe(5_000);
    expect(esperaParaRenovar(en(-60_000), T0)).toBe(5_000);
  });
});

describe('validarEntrada', () => {
  it('pide los dos datos y que el correo tenga forma de correo', () => {
    expect(validarEntrada({ correo: '', contrasena: '' })).toEqual({
      ok: false,
      error: { correo: 'Escribe tu correo', contrasena: 'Escribe tu contraseña' },
    });
    const malCorreo = validarEntrada({ correo: 'ana@hotel', contrasena: 'x' });
    expect(malCorreo.ok ? '' : malCorreo.error.correo).toMatch(/nombre@hotel\.co/);
  });

  it('quita los espacios del correo pero nunca toca la contraseña', () => {
    expect(validarEntrada({ correo: '  ana@hotel.co ', contrasena: ' con espacios ' })).toEqual({
      ok: true,
      valor: { correo: 'ana@hotel.co', contrasena: ' con espacios ' },
    });
  });
});
