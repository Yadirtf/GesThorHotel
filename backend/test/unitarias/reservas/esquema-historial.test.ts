import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  aRespuestaHistorial,
  esquemaHistorial,
} from '../../../src/modulos/reservas/presentacion/esquema-historial';

const RESERVA = {
  reservaId: 'aaaaaaaa-0000-4000-8000-000000000001',
  sedeId: 'aaaaaaaa-0000-4000-8000-000000000002',
  sede: 'Centro',
  numero: 7,
  entrada: '2026-12-01',
  salida: '2026-12-03',
  tipo: 'Doble',
};

describe('aRespuestaHistorial', () => {
  it('manda el dinero como texto exacto, con y sin cancelación', () => {
    const total = Dinero.dePesos(240_000n);
    const penalidad = Dinero.dePesos(48_000n);
    const respuesta = aRespuestaHistorial({
      hayMas: true,
      reservas: [
        { ...RESERVA, total, cancelacion: null },
        {
          ...RESERVA,
          total,
          cancelacion: { motivo: 'huesped', penalidad },
        },
      ] as unknown as Parameters<typeof aRespuestaHistorial>[0]['reservas'],
    });
    expect(respuesta.reservas.map((r) => [r.total, r.cancelacion?.penalidad])).toEqual([
      ['240000.00', undefined],
      ['240000.00', '48000.00'],
    ]);
    expect(esquemaHistorial.safeParse(respuesta).error).toBeUndefined();
  });
});
