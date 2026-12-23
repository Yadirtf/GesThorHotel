import { describe, expect, it } from 'vitest';

import { armarEmbudo } from './embudo';

const con = (abierto: number, vieronTotal: number, cuenta: number, creada: number) =>
  armarEmbudo({
    'armador-abierto': abierto,
    'armador-precio': vieronTotal,
    'armador-cuenta': cuenta,
    'armador-whatsapp': 0,
    'cuenta-creada': creada,
  });

describe('dónde se van los hoteles (#83)', () => {
  it('compara cada paso con el anterior y señala donde se van más personas, no el peor porcentaje', () => {
    const { escalones, peor } = con(120, 48, 12, 1);
    expect(escalones.map(({ perdidos, porcentaje }) => [perdidos, porcentaje])).toEqual([
      [null, null],
      [72, 60],
      [36, 75],
      [11, 92],
    ]);
    expect(peor).toBe('armador-precio');
  });

  it('si empatan, el primero; si nadie se va, ninguno', () => {
    expect(con(40, 30, 20, 20).peor).toBe('armador-precio');
    expect(con(40, 40, 40, 40).peor).toBeNull();
  });

  it('un paso con más que el anterior no inventa un porcentaje, y sobre cero tampoco', () => {
    const { escalones } = con(30, 0, 5, 5);
    expect(escalones[2]).toMatchObject({ perdidos: -5, porcentaje: null });
    expect(escalones[3]).toMatchObject({ perdidos: 0, porcentaje: null });
  });

  it('con menos de 20 visitas no señala nada', () => {
    expect(con(19, 1, 0, 0)).toMatchObject({ pocas: true, peor: null });
    expect(con(20, 1, 0, 0)).toMatchObject({ pocas: false, peor: 'armador-precio' });
  });
});
