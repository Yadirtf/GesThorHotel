import { describe, expect, it } from 'vitest';
import { esFestivo, sumarDiasHabiles } from '../src/fecha/dias-habiles.js';
import { type Fecha, finDeRetracto, leerFecha, sumarDias } from '../src/index.js';

const f = (texto: string): Fecha => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error(texto);
  return fecha;
};
const festivosDe = (anio: number): string[] =>
  Array.from({ length: 366 }, (_, i) => sumarDias(f(`${anio}-01-01`), i))
    .filter((dia) => dia.startsWith(String(anio)) && esFestivo(dia))
    .map((dia) => dia.slice(5));

describe('días hábiles en Colombia', () => {
  it('conoce los festivos de 2026, con el nuevo de Chiquinquirá en lunes', () => {
    expect(festivosDe(2026).join(' ')).toBe(
      '01-01 01-12 03-23 04-02 04-03 05-01 05-18 06-08 06-15 06-29 07-13 07-20 08-07 08-17 10-12 11-02 11-16 12-08 12-25',
    );
  });

  it('conoce los de 2027, cuando Pascua cae en marzo, y no pone el nuevo en 2025', () => {
    expect(festivosDe(2027).join(' ')).toBe(
      '01-01 01-11 03-22 03-25 03-26 05-01 05-10 05-31 06-07 07-05 07-12 07-20 08-07 08-16 10-18 11-01 11-15 12-08 12-25',
    );
    // San Pedro y Sagrado Corazón cayeron el mismo lunes, 30 de junio.
    expect(festivosDe(2025)).toHaveLength(17);
    expect(festivosDe(2025)).not.toContain('07-14');
  });

  it('cuenta desde el día siguiente y salta fines de semana y festivos', () => {
    // Miércoles 23 de diciembre: 24, (25 festivo), 28, 29, 30, 31.
    expect(sumarDiasHabiles(f('2026-12-23'), 5)).toBe('2026-12-31');
    expect(sumarDiasHabiles(f('2026-02-02'), 5)).toBe('2026-02-09');
    expect(sumarDiasHabiles(f('2026-02-07'), 1)).toBe('2026-02-09');
  });
});

describe('finDeRetracto', () => {
  const venta = f('2026-12-23');
  it('da hasta el quinto día hábil si la estadía empieza después', () => {
    expect(finDeRetracto(venta, f('2027-01-15'))).toBe('2026-12-31');
  });
  it('no pasa del día de entrada', () => {
    expect(finDeRetracto(venta, f('2026-12-29'))).toBe('2026-12-29');
    expect(finDeRetracto(venta, f('2026-12-28'))).toBe('2026-12-28');
  });
  it('no hay si la estadía empieza antes de cinco días', () => {
    expect(finDeRetracto(venta, f('2026-12-27'))).toBeNull();
    expect(finDeRetracto(venta, f('2026-12-22'))).toBeNull();
  });
});
