import { fechaEn, leerFecha, sumarDias } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { ZONA_HOTEL } from '../../../src/compartido/dominio/zona-hotel';
import { leerNoches } from '../../../src/modulos/reservas/dominio/noches';

const HOY = leerFecha('2026-12-22')!;
const leer = (entrada: string, salida: string) => {
  const r = leerNoches({ entrada, salida }, HOY);
  return r.ok ? 'ok' : r.error.codigo;
};
const INVALIDAS = 'disponibilidad.fechas_invalidas';

describe('noches de una estadía', () => {
  it('entre 1 y 366, en orden', () => {
    expect(leer('2027-01-10', '2027-01-10')).toBe(INVALIDAS);
    expect(leer('2027-01-11', '2027-01-10')).toBe(INVALIDAS);
    expect(leer('2027-01-10', '2027-01-11')).toBe('ok');
    expect(leer('2027-01-10', sumarDias(leerFecha('2027-01-10')!, 366))).toBe('ok');
    expect(leer('2027-01-10', sumarDias(leerFecha('2027-01-10')!, 367))).toBe(INVALIDAS);
  });

  it('solo días que existen, escritos completos', () => {
    for (const mala of ['2027-02-30', '', '2027-1-10', '10/01/2027', 'infinity', '2027-01-1a']) {
      expect(leer(mala, '2027-03-02'), mala).toBe(INVALIDAS);
      expect(leer('2027-01-10', mala), mala).toBe(INVALIDAS);
    }
  });

  it('desde ayer y hasta 730 días adelante', () => {
    expect(leer('2026-12-21', '2026-12-23')).toBe('ok');
    expect(leer('2026-12-20', '2026-12-23')).toBe('disponibilidad.entrada_pasada');
    const [ultima, tarde] = [sumarDias(HOY, 730), sumarDias(HOY, 731)];
    expect(leer(ultima, sumarDias(ultima, 1))).toBe('ok');
    expect(leer(tarde, sumarDias(tarde, 1))).toBe('disponibilidad.muy_lejana');
  });

  it('el día cambia a la medianoche de Colombia, no a la de UTC', () => {
    expect(fechaEn(new Date('2026-12-23T04:59:59Z'), ZONA_HOTEL)).toBe('2026-12-22');
    expect(fechaEn(new Date('2026-12-23T05:00:00Z'), ZONA_HOTEL)).toBe('2026-12-23');
  });
});
