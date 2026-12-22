import { describe, expect, it } from 'vitest';
import { diasEntre, fechaEn, horaEn, leerFecha, sumarDias } from '../src/index.js';

const f = (texto: string) => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error(texto);
  return fecha;
};

describe('Fecha', () => {
  it('acepta días que existen y nada más', () => {
    expect(leerFecha('2028-02-29')).toBe('2028-02-29');
    for (const malo of [
      '2027-02-29',
      '2027-02-30',
      '2027-13-01',
      '2027-00-10',
      '12027-01-01',
      '2027-1-1',
      '2027-01-01T00:00:00Z',
      ' 2027-01-01',
      'infinity',
      '',
    ]) {
      expect(leerFecha(malo), malo).toBeNull();
    }
  });

  it('suma y cuenta días cruzando meses, años y bisiestos', () => {
    expect(sumarDias(f('2026-12-31'), 1)).toBe('2027-01-01');
    expect(sumarDias(f('2028-03-01'), -1)).toBe('2028-02-29');
    expect(diasEntre(f('2026-12-15'), f('2027-01-15'))).toBe(31);
    expect(diasEntre(f('2027-01-15'), f('2026-12-15'))).toBe(-31);
  });

  it('no inventa fechas fuera del calendario', () => {
    expect(() => sumarDias(f('9999-12-31'), 1)).toThrow(RangeError);
  });

  it('dice qué día es en Colombia, no en UTC', () => {
    expect(fechaEn(new Date('2026-12-22T04:59:59Z'), 'America/Bogota')).toBe('2026-12-21');
    expect(fechaEn(new Date('2026-12-22T05:00:00Z'), 'America/Bogota')).toBe('2026-12-22');
  });

  it('la hora de Colombia va de 00:00 a 23:59, con ceros, para compararla como texto', () => {
    const hora = (instante: string) => horaEn(new Date(instante), 'America/Bogota');
    expect(hora('2026-12-22T05:00:00Z')).toBe('00:00');
    expect(hora('2026-12-22T04:59:59Z')).toBe('23:59');
    expect(hora('2026-12-22T14:05:00Z')).toBe('09:05');
  });
});
