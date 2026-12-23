import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { lugarPedido, validarCambio } from './cambio';

const f = (texto: string) => texto as Fecha;
const HOY = f('2026-12-23');
const lugar = (entrada: string, salida: string) => ({
  ...{ habitacionId: 'a', entrada: f(entrada), salida: f(salida) },
});
const ANTES = lugar('2026-12-24', '2026-12-26');
const EMPEZADA = lugar('2026-12-01', '2026-12-25');

describe('qué se puede pedir', () => {
  it('sin cambios o a medio escribir no se pregunta nada', () => {
    expect(lugarPedido(ANTES, ANTES, HOY)).toBeNull();
    expect(lugarPedido({ ...ANTES, salida: '' }, ANTES, HOY)).toBeNull();
    expect(lugarPedido({ ...ANTES, habitacionId: 'b' }, ANTES, HOY)).toMatchObject({
      habitacionId: 'b',
    });
  });

  it('una entrada nueva no puede ser de ayer', () => {
    const ayer = { entrada: '2026-12-22', salida: '2026-12-26' };
    expect(validarCambio(ayer, ANTES, HOY).entrada).toMatch(/ya pasó/);
    expect(validarCambio({ ...ayer, entrada: '2026-12-23' }, ANTES, HOY)).toEqual({});
  });

  it('la que ya empezó solo se alarga, aunque haya entrado hace semanas', () => {
    expect(validarCambio({ ...EMPEZADA, salida: '2026-12-28' }, EMPEZADA, HOY)).toEqual({});
    expect(validarCambio({ ...EMPEZADA, salida: '2026-12-24' }, EMPEZADA, HOY).salida).toMatch(
      /más noches/,
    );
  });
});
