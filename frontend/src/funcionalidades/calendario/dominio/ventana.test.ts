import { describe, expect, it } from 'vitest';

import { f } from './apoyo-pruebas';
import { leerVista, ventanaDe } from './ventana';

const HOY = f('2026-12-22');

describe('días que se ven', () => {
  it('avanza por semanas en la cuadrícula y de a uno en el día', () => {
    expect(ventanaDe(HOY, HOY, 'dos-semanas', false)).toMatchObject({
      noches: 14,
      anterior: '2026-12-15',
      siguiente: '2026-12-29',
    });
    expect(ventanaDe(HOY, HOY, 'dia', false)).toMatchObject({
      noches: 8,
      anterior: '2026-12-21',
      siguiente: '2026-12-23',
    });
  });

  it('se queda dentro de lo que la API deja ver', () => {
    const lejos = ventanaDe(f('2030-01-01'), HOY, 'semana', false);
    expect(lejos).toMatchObject({ desde: lejos.maximo, siguiente: null });
    expect(ventanaDe(f('2020-01-01'), HOY, 'semana', false)).toMatchObject({
      desde: '2026-11-21',
      anterior: null,
    });
  });

  it('con PIN, de ayer a dos semanas, también al mirar los últimos días uno por uno', () => {
    expect(ventanaDe(HOY, HOY, 'dos-semanas', true)).toMatchObject({
      anterior: '2026-12-21',
      siguiente: null,
    });
    expect(ventanaDe(f('2027-02-01'), HOY, 'dia', true)).toMatchObject({
      desde: '2027-01-04',
      noches: 1,
      siguiente: null,
    });
  });

  it('de la dirección solo toma lo que entiende', () => {
    expect(leerVista({ desde: '2026-12-25', por: 'tipo', ver: 'dia' })).toEqual({
      desde: '2026-12-25',
      por: 'tipo',
      ver: 'dia',
    });
    expect(leerVista({ desde: '2026-02-30', por: 'x', ver: 1, otro: 'y' })).toEqual({});
  });
});
