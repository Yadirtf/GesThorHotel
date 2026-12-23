import { describe, expect, it } from 'vitest';

import type { PlanEscrito } from './plan-escrito';
import { conSedes, elegirSede, faltaDeSedes, nombresDeSedes, planDelHotel } from './sedes-del-plan';

const PLAYA = { sedeId: 'playa', nombre: 'Playa' };
const CENTRO = { sedeId: 'centro', nombre: 'Centro' };
const NORTE = { sedeId: 'norte', nombre: 'Norte' };
const plan = (...sedes: readonly (string | null)[]): PlanEscrito =>
  sedes.map((sedeId, clave) => ({ clave, sedeId, habitaciones: '10', modulos: [] }));
const sedesDe = (p: PlanEscrito) => p.map((s) => s.sedeId);

describe('las sedes del plan', () => {
  it('empieza con una fila por sede del hotel', () => {
    expect(sedesDe(planDelHotel([PLAYA, CENTRO]))).toEqual(['playa', 'centro']);
    expect(sedesDe(planDelHotel(null))).toEqual([null]);
  });

  it('con una sola sede no hay nada que elegir', () => {
    expect(sedesDe(conSedes(plan(null), [PLAYA]))).toEqual(['playa']);
  });

  it('completa la última que queda, pero no adivina entre varias', () => {
    expect(sedesDe(conSedes(plan('playa', null), [PLAYA, CENTRO]))).toEqual(['playa', 'centro']);
    expect(sedesDe(conSedes(plan(null, null), [PLAYA, CENTRO]))).toEqual([null, null]);
    expect(sedesDe(conSedes(plan('playa', null), [PLAYA, CENTRO, NORTE]))).toEqual(['playa', null]);
  });

  it('suelta la que ya no está activa', () => {
    expect(sedesDe(conSedes(plan('playa', 'vieja'), [PLAYA, CENTRO, NORTE]))).toEqual([
      'playa',
      null,
    ]);
  });

  it('elegir una que está en otra fila las intercambia', () => {
    const hotel = [PLAYA, CENTRO, NORTE];
    expect(sedesDe(elegirSede(plan('playa', 'centro', 'norte'), 0, 'norte', hotel))).toEqual([
      'norte',
      'centro',
      'playa',
    ]);
    expect(sedesDe(elegirSede(plan(null, 'centro'), 0, 'centro', hotel))).toEqual(['centro', null]);
  });

  it('quien no va a pagar no elige sedes', () => {
    expect(conSedes(plan(null, null), null)).toEqual(plan(null, null));
    expect(faltaDeSedes(plan(null, null), null)).toBeNull();
  });

  it('dice qué falta para pagar por todas', () => {
    const hotel = [PLAYA, CENTRO, NORTE];
    expect(faltaDeSedes(plan('playa', 'centro', 'norte'), hotel)).toBeNull();
    expect(faltaDeSedes(plan('playa', null, null), hotel)).toEqual({ tipo: 'elegir' });
    expect(faltaDeSedes(plan('playa'), hotel)).toEqual({ tipo: 'cantidad', plan: 1, hotel: 3 });
    expect(faltaDeSedes(plan('playa', null), [PLAYA])).toEqual({
      tipo: 'cantidad',
      plan: 2,
      hotel: 1,
    });
  });

  it('las llama por su nombre solo si se sabe cuál es cada una', () => {
    expect(nombresDeSedes(plan('centro', 'playa'), [PLAYA, CENTRO])).toEqual(['Centro', 'Playa']);
    expect(nombresDeSedes(plan('centro', null), [PLAYA, CENTRO])).toBeNull();
    expect(nombresDeSedes(plan('playa'), [PLAYA])).toBeNull();
    expect(nombresDeSedes(plan(null), null)).toBeNull();
  });
});
