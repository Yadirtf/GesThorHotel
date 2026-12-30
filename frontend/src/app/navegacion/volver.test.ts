import { describe, expect, it } from 'vitest';

import { destinoSeguro, leerVolver, volverAlArmador } from './volver';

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
      '/reservas/grupos/nuevo',
      '/reservas/grupos/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
      '/reservas/grupos/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10/agregar',
      '/reservas/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10/cuenta',
      '/pagar/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
      '/pagar/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10?id=01-1531231271-19365',
      '/empresas',
      '/empresas/nueva',
      '/empresas/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
      '/empresas/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10/cuenta',
      '/llegadas',
      '/cierre-dia',
      '/caja',
      '/caja/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10/cerrar',
      '/calendario',
      '/politicas',
      '/actividad',
      '/informes',
      '/informes/caja',
      '/informes/caja/3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10',
      '/mi-plan',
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

describe('volver al armador con el plan escrito', () => {
  const CON = '3f2b6c1e-6d1a-4c39-9f53-0b8f3c2a1d10';

  it('lleva el plan elegido y lo escrito', () => {
    expect(volverAlArmador({ con: CON, plan: '20:lavanderia.motor-reservas,8' })).toBe(
      `/arma-tu-plan?con=${CON}&plan=20:lavanderia.motor-reservas,8`,
    );
    expect(volverAlArmador({ plan: '20' })).toBe('/arma-tu-plan?plan=20');
    // Doscientas sedes caben.
    const doscientas = Array.from({ length: 200 }, () => '5000').join(',');
    expect(volverAlArmador({ plan: doscientas })).toContain(doscientas);
  });

  it('lo que no sirve se queda; el armador, no', () => {
    expect(volverAlArmador({ con: CON, plan: 'x'.repeat(50) })).toBe(`/arma-tu-plan?con=${CON}`);
    expect(volverAlArmador({ con: CON, plan: Array(199).fill('20:lavanderia').join(',') })).toBe(
      `/arma-tu-plan?con=${CON}`,
    );
    expect(volverAlArmador({ con: '//evil.co' })).toBe('/arma-tu-plan');
    expect(volverAlArmador({})).toBe('/arma-tu-plan');
  });

  it('solo acepta su propia dirección', () => {
    for (const malo of [
      '/arma-tu-plan?con=//evil.co',
      '/arma-tu-plan?x=1',
      '/arma-tu-plan//evil.co',
      '/arma-tu-plan#x',
      '/arma-tu-plan?plan=20&con=https://evil.co',
      '/arma-tu-plan?plan=20\n',
      `/arma-tu-plan?plan=${'20,'.repeat(700)}20`,
    ]) {
      expect(destinoSeguro(malo)).toBe('/');
    }
  });
});
