import { describe, expect, it } from 'vitest';

import { Dinero } from '@gesthor/dominio';

import { accionesDe, type CostoDeCancelar, opcionDe } from './cancelacion';

const costo = (...motivos: CostoDeCancelar['opciones'][number]['motivo'][]): CostoDeCancelar => ({
  gratisHasta: null,
  nuncaGratis: false,
  opciones: motivos.map((motivo) => ({
    motivo,
    penalidad: motivo === 'hotel' ? Dinero.cero() : Dinero.dePesos(84_000n),
  })),
});

describe('qué se puede hacer con una reserva', () => {
  it('ofrece cada botón solo cuando su motivo se puede hoy', () => {
    expect(accionesDe(['huesped', 'hotel'])).toEqual(['cancelar']);
    expect(accionesDe(['hotel', 'no-show'])).toEqual(['no-llego', 'cancelar']);
    expect(accionesDe(['no-show'])).toEqual(['no-llego']);
    expect(accionesDe([])).toEqual([]);
  });

  it('por defecto cancela el huésped; por el hotel, solo si se dice o si es lo único posible', () => {
    const antes = costo('huesped', 'hotel');
    expect(opcionDe(antes, 'cancelar', false)?.motivo).toBe('huesped');
    expect(opcionDe(antes, 'cancelar', true)?.motivo).toBe('hotel');
    expect(opcionDe(antes, 'no-llego', false)).toBeNull();
    const despues = costo('hotel', 'no-show');
    expect(opcionDe(despues, 'cancelar', false)?.motivo).toBe('hotel');
    expect(opcionDe(despues, 'no-llego', false)?.motivo).toBe('no-show');
  });
});
