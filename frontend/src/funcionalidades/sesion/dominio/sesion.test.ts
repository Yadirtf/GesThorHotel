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
  it('pide los dos datos y que un correo tenga forma de correo', () => {
    expect(validarEntrada({ identificador: '', contrasena: '' })).toEqual({
      ok: false,
      error: {
        identificador: 'Escribe tu correo o tu usuario',
        contrasena: 'Escribe tu contraseña',
      },
    });
    const malCorreo = validarEntrada({ identificador: 'ana@hotel', contrasena: 'x' });
    expect(malCorreo.ok ? '' : malCorreo.error.identificador).toMatch(/nombre@hotel\.co/);
  });

  it('un usuario sin «@» pasa tal cual: lo juzga la API', () => {
    expect(validarEntrada({ identificador: ' ana.centro ', contrasena: 'x' })).toEqual({
      ok: true,
      valor: { identificador: 'ana.centro', contrasena: 'x' },
    });
  });

  it('quita los espacios del correo pero nunca toca la contraseña', () => {
    expect(
      validarEntrada({ identificador: '  ana@hotel.co ', contrasena: ' con espacios ' }),
    ).toEqual({
      ok: true,
      valor: { identificador: 'ana@hotel.co', contrasena: ' con espacios ' },
    });
  });
});
