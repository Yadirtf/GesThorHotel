import { describe, expect, it } from 'vitest';

import { textosDe } from './textos-buscador';

const con =
  (...rutas: string[]) =>
  (ruta: string) =>
    rutas.includes(ruta);

describe('Qué ofrece buscar el buscador (#84)', () => {
  it('a recepción, todo', () => {
    expect(textosDe(con('/huespedes', '/reservas', '/limpieza'), false)).toEqual({
      etiqueta: 'Huésped, reserva o habitación',
      ayuda: 'Un nombre o un número: documento, celular, reserva o habitación.',
    });
  });

  it('a camarería solo habitaciones, y con PIN no ofrece el nombre', () => {
    expect(textosDe(con('/limpieza'), true)).toEqual({
      etiqueta: 'Habitación',
      ayuda: 'El número de la habitación.',
    });
    expect(textosDe(con('/huespedes'), true).ayuda).toBe('Un número: documento o celular.');
  });
});
