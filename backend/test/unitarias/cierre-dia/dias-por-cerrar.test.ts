import { type Fecha, leerFecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { nocheDe } from '../../../src/compartido/dominio/noche-de-hotel';
import { diasPorCerrar } from '../../../src/modulos/cierre-dia/dominio/dias-por-cerrar';

const f = (texto: string): Fecha => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error(texto);
  return fecha;
};
const a = (hora: string) => nocheDe(new Date(`2027-01-01T${hora}:00-05:00`));

describe('qué días se pueden cerrar', () => {
  it('la noche termina a las 5:00, también al cambiar de año', () => {
    expect(diasPorCerrar(f('2026-12-30'), a('04:59'))).toBeNull();
    expect(diasPorCerrar(f('2026-12-30'), a('05:00'))).toEqual({
      desde: '2026-12-31',
      hasta: '2026-12-31',
    });
  });

  it('quien nunca ha cerrado empieza por la última noche', () => {
    expect(diasPorCerrar(null, f('2027-03-01'))).toEqual({
      desde: '2027-02-28',
      hasta: '2027-02-28',
    });
  });

  it('todos los atrasados, hasta 366 de una vez', () => {
    expect(diasPorCerrar(f('2027-01-31'), f('2027-02-05'))).toEqual({
      desde: '2027-02-01',
      hasta: '2027-02-04',
    });
    expect(diasPorCerrar(f('2025-12-31'), f('2027-01-02'))).toEqual({
      desde: '2026-01-01',
      hasta: '2027-01-01',
    });
    expect(diasPorCerrar(f('2025-12-31'), f('2027-01-03'))?.hasta).toBe('2027-01-01');
  });

  it('al día, o con el reloj atrás del último cierre, no hay nada', () => {
    expect(diasPorCerrar(f('2027-02-04'), f('2027-02-05'))).toBeNull();
    expect(diasPorCerrar(f('2027-02-09'), f('2027-02-05'))).toBeNull();
  });
});
