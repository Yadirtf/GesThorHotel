import { Dinero, type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { impideCambiar } from '../../../src/modulos/reservas/dominio/cambio-estadia';
import {
  type Condiciones,
  firmeDesde,
  motivosPosibles,
  penalidadDe,
  plazoGratis,
} from '../../../src/modulos/reservas/dominio/cancelacion';

const f = (texto: string): Fecha => leerFecha(texto)!;
const noches = { entrada: f('2027-01-10'), salida: f('2027-01-12') };
const con = (dias: Condiciones['diasCancelacionGratis']): Condiciones => ({
  horaEntrada: '15:00',
  diasCancelacionGratis: dias,
  noReembolsableDesde: null,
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
    expect(motivosPosibles({ ...noches, llegada: null }, f(hoy))).toEqual(motivos);
  });
});

it('con check-in no se cancela ningún día', () => {
  for (const hoy of ['2027-01-10', '2027-01-11', '2027-01-12'])
    expect(motivosPosibles({ ...noches, llegada: {} }, f(hoy))).toEqual([]);
});

describe('lo que corresponde cobrar', () => {
  it.each([
    [0, '2027-01-10'],
    [1, '2027-01-09'],
    [3, '2027-01-07'],
    [7, '2027-01-03'],
  ] as const)('con %i días gratis: hasta las 15:00 del %s, ese minuto incluido', (dias, limite) => {
    expect(plazoGratis(noches, con(dias))).toEqual({ fecha: limite, hora: '15:00' });
    expect(cobro(dias, limite, '14:59')).toBe('0.00');
    expect(cobro(dias, limite, '15:00')).toBe('0.00');
    expect(cobro(dias, limite, '15:01')).toBe('72000.00');
  });

  it('con un plan no reembolsable no cuenta la política: hasta el quinto día hábil de la venta', () => {
    const vendida = (dia: string) => ({ ...con(null), noReembolsableDesde: f(dia) });
    const cobrado = (
      dia: string,
      fecha: string,
      hora: string,
      motivo: 'huesped' | 'hotel' = 'huesped',
    ) =>
      penalidadDe(motivo, { ...noches, total: Dinero.dePesos(360_000n) }, vendida(dia), {
        fecha: f(fecha),
        hora,
      }).aTexto();
    expect(plazoGratis(noches, vendida('2026-12-23'))).toEqual({
      fecha: '2026-12-31',
      hora: '23:59',
    });
    expect(cobrado('2026-12-23', '2026-12-31', '23:59')).toBe('0.00');
    expect(cobrado('2026-12-23', '2027-01-01', '00:00')).toBe('72000.00');
    // El quinto día hábil cae después de la entrada: hasta la hora de entrar.
    expect(plazoGratis(noches, vendida('2027-01-05'))).toEqual({
      fecha: '2027-01-10',
      hora: '15:00',
    });
    // Llega antes de cinco días: cuesta desde que reservó, salvo que sea por el hotel.
    expect(plazoGratis(noches, vendida('2027-01-06'))).toBe('nunca');
    expect(cobrado('2027-01-06', '2027-01-06', '08:00')).toBe('72000.00');
    expect(cobrado('2027-01-06', '2027-01-06', '08:00', 'hotel')).toBe('0.00');
  });

  it('sin política de cobro, nunca; si es por el hotel, tampoco', () => {
    expect(plazoGratis(noches, con(null))).toBe('siempre');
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

describe('desde cuándo lo que debe ya no puede bajar (#101)', () => {
  const viva = { llegada: null, cierre: null, cancelacion: null };
  const de = (cuantas: number) => ({ ...noches, salida: sumarDias(noches.entrada, cuantas) });

  it.each([
    [1, '2027-01-18'],
    [6, '2027-01-18'],
    [7, '2027-01-18'],
    [8, '2027-01-19'],
    [10, '2027-01-21'],
  ])('%d noches: %s, y el día antes todavía puede', (cuantas, desde) => {
    const estadia = de(cuantas);
    expect(firmeDesde({ ...estadia, ...viva })).toBe(desde);
    const lugar = { ...estadia, habitacionId: 'h' };
    const corta = { ...lugar, salida: sumarDias(lugar.entrada, cuantas - 1) };
    for (let dias = 0; dias < 30; dias += 1) {
      const hoy = sumarDias(f(desde), dias);
      expect(motivosPosibles({ ...estadia, llegada: null }, hoy)).toEqual([]);
      expect(impideCambiar(viva, lugar, corta, { hoy, cancelarCuesta: false })).not.toBeNull();
    }
    const antes = sumarDias(f(desde), -1);
    const sePuede =
      motivosPosibles({ ...estadia, llegada: null }, antes).length > 0 || antes <= estadia.salida;
    expect(sePuede).toBe(true);
  });

  it('con check-in o cancelada, ya', () => {
    expect(firmeDesde({ ...noches, ...viva, llegada: {} })).toBeNull();
    expect(firmeDesde({ ...noches, ...viva, cancelacion: {} })).toBeNull();
  });
});
