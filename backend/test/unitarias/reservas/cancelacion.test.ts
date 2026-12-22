import { Dinero, type Fecha, leerFecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  type Condiciones,
  gratisHasta,
  motivosPosibles,
  penalidadDe,
} from '../../../src/modulos/reservas/dominio/cancelacion';

const f = (texto: string): Fecha => leerFecha(texto)!;
const noches = { entrada: f('2027-01-10'), salida: f('2027-01-12') };
const con = (dias: Condiciones['diasCancelacionGratis']): Condiciones => ({
  horaEntrada: '15:00',
  diasCancelacionGratis: dias,
});
const cobro = (
  dias: Condiciones['diasCancelacionGratis'],
  fecha: string,
  hora: string,
  pesos = 360_000n,
  motivo: 'huesped' | 'hotel' | 'no-show' = 'huesped',
) =>
  penalidadDe(motivo, { ...noches, total: Dinero.dePesos(pesos) }, con(dias), {
    fecha: f(fecha),
    hora,
  }).aTexto();

describe('qué se puede hacer cada día', () => {
  it.each([
    ['2026-12-01', ['huesped', 'hotel']],
    ['2027-01-10', ['huesped', 'hotel']],
    ['2027-01-11', ['hotel', 'no-show']],
    ['2027-01-12', ['no-show']],
    ['2027-01-17', ['no-show']],
    ['2027-01-18', []],
  ])('el %s: %j', (hoy, motivos) => {
    expect(motivosPosibles(noches, f(hoy))).toEqual(motivos);
  });
});

describe('lo que corresponde cobrar', () => {
  it.each([
    [0, '2027-01-10'],
    [1, '2027-01-09'],
    [3, '2027-01-07'],
    [7, '2027-01-03'],
  ] as const)('con %i días gratis: hasta las 15:00 del %s, ese minuto incluido', (dias, limite) => {
    expect(gratisHasta(noches, con(dias))).toEqual({ fecha: limite, hora: '15:00' });
    expect(cobro(dias, limite, '14:59')).toBe('0.00');
    expect(cobro(dias, limite, '15:00')).toBe('0.00');
    expect(cobro(dias, limite, '15:01')).toBe('72000.00');
  });

  it('sin política de cobro, nunca; si es por el hotel, tampoco', () => {
    expect(gratisHasta(noches, con(null))).toBeNull();
    expect(cobro(null, '2027-01-12', '10:00', 360_000n, 'no-show')).toBe('0.00');
    expect(cobro(7, '2027-01-10', '23:59', 360_000n, 'hotel')).toBe('0.00');
    expect(cobro(0, '2027-01-11', '00:00', 360_000n, 'no-show')).toBe('72000.00');
  });

  it('en pesos enteros y nunca más del 20 %', () => {
    for (const [total, penalidad] of [
      [1_000n, '200.00'],
      [1_001n, '200.00'],
      [1_004n, '200.00'],
      [1_005n, '201.00'],
      [732_000_000_000n, '146400000000.00'],
    ] as const) {
      expect(cobro(1, '2027-01-10', '10:00', total)).toBe(penalidad);
    }
  });
});
