import { Dinero, leerFecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import type { Tramo } from '../dominio/reserva';
import { textoPorNoche } from './textos-precio';

const desde = leerFecha('2026-12-22') as Tramo['desde'];
const tramo = (noches: number, pesos: bigint): Tramo => ({
  desde,
  noches,
  precio: Dinero.dePesos(pesos),
});
const dicho = (...tramos: Tramo[]) => textoPorNoche(tramos).replace(/\u00a0/g, ' ');

describe('de dónde sale el total', () => {
  it('se dice en una frase aunque las noches valgan distinto', () => {
    expect(dicho(tramo(3, 180_000n))).toBe('$ 180.000 por noche');
    expect(dicho(tramo(1, 180_000n), tramo(2, 220_000n))).toBe(
      '1 noche de $ 180.000 y 2 de $ 220.000',
    );
    expect(dicho(tramo(1, 200_000n), tramo(2, 180_000n), tramo(1, 250_000n))).toBe(
      'Entre $ 180.000 y $ 250.000 por noche',
    );
  });
});
