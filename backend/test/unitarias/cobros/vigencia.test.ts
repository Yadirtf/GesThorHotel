import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  inicioDelDia,
  ultimoDia,
  vigenciaDesde,
} from '../../../src/modulos/cobros/dominio/vigencia';

describe('vigencia de un pago', () => {
  it.each([
    ['2026-12-23', '2027-01-23', '2027-01-22'],
    ['2026-12-31', '2027-01-31', '2027-01-30'],
    ['2027-01-31', '2027-02-28', '2027-02-27'],
    ['2028-01-31', '2028-02-29', '2028-02-28'],
    ['2028-02-29', '2028-03-29', '2028-03-28'],
    ['2027-03-31', '2027-04-30', '2027-04-29'],
  ])('pagado el %s deja de cubrir el %s y el último día es el %s', (desde, hasta, ultimo) => {
    const vigencia = vigenciaDesde(desde as Fecha);
    expect(vigencia).toEqual({ desde, hasta });
    expect(ultimoDia(vigencia)).toBe(ultimo);
  });

  it('el día empieza a medianoche de Colombia', () => {
    expect(inicioDelDia('2026-12-23' as Fecha).toISOString()).toBe('2026-12-23T05:00:00.000Z');
  });
});
