import { describe, expect, it } from 'vitest';

import { construirRuta } from './construir-ruta';

describe('construirRuta', () => {
  it('deja igual una ruta sin parámetros', () => {
    expect(construirRuta('/api/v1/salud')).toBe('/api/v1/salud');
  });

  it('reemplaza los parámetros de ruta codificados', () => {
    expect(construirRuta('/api/v1/sedes/{sede}/habitaciones/{id}', { sede: 'a b', id: 7 })).toBe(
      '/api/v1/sedes/a%20b/habitaciones/7',
    );
  });

  it('un parámetro no puede cambiar de ruta: codifica "/", "?", "#" y los puntos', () => {
    expect(construirRuta('/api/v1/reservas/{id}', { id: '../../admin' })).toBe(
      '/api/v1/reservas/%2E%2E%2F%2E%2E%2Fadmin',
    );
    expect(construirRuta('/api/v1/reservas/{id}', { id: '..' })).toBe('/api/v1/reservas/%2E%2E');
    expect(construirRuta('/api/v1/reservas/{id}', { id: 'x?y#z' })).toBe(
      '/api/v1/reservas/x%3Fy%23z',
    );
  });

  it('arma la consulta y omite los valores indefinidos', () => {
    expect(
      construirRuta('/api/v1/reservas', {}, { pagina: 2, estado: ['a', 'b'], vacio: undefined }),
    ).toBe('/api/v1/reservas?pagina=2&estado=a&estado=b');
    expect(construirRuta('/api/v1/reservas', {}, { q: 'a&b=c' })).toBe(
      '/api/v1/reservas?q=a%26b%3Dc',
    );
  });

  it('lanza si falta un parámetro (los tipos del contrato lo impiden)', () => {
    expect(() => construirRuta('/api/v1/reservas/{id}', {})).toThrow(TypeError);
  });
});
