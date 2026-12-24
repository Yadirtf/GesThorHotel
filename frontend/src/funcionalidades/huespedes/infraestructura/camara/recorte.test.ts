import { describe, expect, it } from 'vitest';

import { aGris, franjaDe } from './recorte';

describe('lo que queda detrás del marco', () => {
  it('con el celular vertical usa todo el ancho; con la cámara horizontal, lo que se ve en el recuadro', () => {
    expect(franjaDe(2160, 3840)).toEqual({ x: 0, y: 1380, ancho: 2160, alto: 1080 });
    expect(franjaDe(1920, 1080)).toEqual({ x: 240, y: 180, ancho: 1440, alto: 720 });
  });

  it('pasa a gris: blanco, negro y el verde más claro que el azul', () => {
    const [blanco, negro, verde, azul] = aGris(
      new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]),
    );
    expect([blanco, negro]).toEqual([255, 0]);
    expect(Number(verde)).toBeGreaterThan(Number(azul));
  });
});
