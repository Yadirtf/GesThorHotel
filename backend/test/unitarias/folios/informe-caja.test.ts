import { describe, expect, it } from 'vitest';
import { recaudoPorMedio } from '../../../src/modulos/folios/dominio/informe-caja';
import { pesos } from './folios-en-memoria';

const visto = (anotado: Parameters<typeof recaudoPorMedio>[0]) =>
  recaudoPorMedio(anotado).map((m) => [m.medio, m.neto.aTexto()]);

describe('lo que quedó de cada medio', () => {
  it('siempre los cuatro, también sin nada', () => {
    expect(visto([])).toEqual([
      ['efectivo', '0.00'],
      ['tarjeta', '0.00'],
      ['nequi', '0.00'],
      ['transferencia', '0.00'],
    ]);
  });

  it('cobrado, menos devuelto y con lo anulado; los descuadres no cambian lo que quedó', () => {
    const [efectivo, , nequi] = recaudoPorMedio([
      { medio: 'efectivo', cobradoHuespedes: pesos(80_000n), devuelto: pesos(30_000n) },
      { medio: 'efectivo', cobradoEmpresas: pesos(20_000n), anulado: pesos(-20_000n) },
      { medio: 'efectivo', faltante: pesos(5_000n) },
      { medio: 'efectivo', sobrante: pesos(5_000n) },
      { medio: 'nequi', devuelto: pesos(30_000n), anulado: pesos(30_000n) },
    ]);
    expect(efectivo?.neto.aTexto()).toBe('50000.00');
    // Faltar en una caja y sobrar en otra no se compensa.
    expect([efectivo?.faltante.aTexto(), efectivo?.sobrante.aTexto()]).toEqual([
      '5000.00',
      '5000.00',
    ]);
    expect(nequi?.neto.aTexto()).toBe('0.00');
  });
});
