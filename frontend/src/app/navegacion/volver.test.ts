import { describe, expect, it } from 'vitest';

import { destinoSeguro, leerVolver } from './volver';

describe('destino al volver de elegir sede', () => {
  it('acepta solo rutas propias conocidas', () => {
    expect(destinoSeguro('/equipo')).toBe('/equipo');
    expect(destinoSeguro('/equipo/invitar')).toBe('/equipo/invitar');
    expect(destinoSeguro('/sedes')).toBe('/sedes');
    for (const ruta of [
      '/habitaciones',
      '/habitaciones/agregar',
      '/habitaciones/tipos/nuevo',
      '/habitaciones/tipos/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
      '/huespedes',
      '/huespedes/nuevo',
      '/huespedes/autorizacion',
      '/huespedes/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
      '/huespedes/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10/corregir',
      '/reservas',
      '/reservas/nueva',
      '/pagar/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
      '/pagar/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10?id=01-1531231271-19365',
      '/politicas',
      '/actividad',
      '/tarifas',
      '/tarifas/precios',
      '/tarifas/temporadas/nueva',
      '/tarifas/planes/nuevo',
      '/tarifas/planes/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
      '/tarifas/temporadas/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
    ]) {
      expect(destinoSeguro(ruta)).toBe(ruta);
    }
    expect(destinoSeguro('/sedes/nueva')).toBe('/sedes/nueva');
    expect(destinoSeguro('/sedes/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10')).toBe(
      '/sedes/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
    );
    expect(destinoSeguro('/equipo/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10')).toBe(
      '/equipo/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
    );
  });

  it('todo lo demás vuelve al inicio', () => {
    for (const malo of [
      '//evil.co',
      'https://evil.co',
      'javascript:alert(1)',
      '/\\evil.co',
      '/equipo/../registro',
      '/equipo?x=1',
      '/sedes/otra',
      '/sedesx',
      '/politicas/otra',
      '/reservas/otra',
      '/habitaciones/tipos',
      '/tarifas/temporadas',
      42,
      undefined,
    ]) {
      expect(destinoSeguro(malo)).toBe('/');
    }
    expect(leerVolver({ volver: '//evil.co' })).toEqual({});
    expect(leerVolver({ volver: '/equipo' })).toEqual({ volver: '/equipo' });
  });
});
