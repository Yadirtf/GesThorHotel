import { describe, expect, it } from 'vitest';

import type { Cambio } from './actividad';
import { detallesDe } from './detalles';
import { movimientoDe } from './ejemplos';
import { contar } from './frases';
import { hoyEnColombia } from './por-dia';

const HOY = hoyEnColombia(new Date('2026-12-22T15:00:00Z'));
const FALTA: readonly Cambio[] = [
  { campo: 'diferenciaCaja', de: 'efectivo', antes: null, despues: '-5000.00' },
  { campo: 'motivoCaja', de: 'efectivo', antes: null, despues: 'cambio-mal-dado' },
  { campo: 'diferenciaCaja', de: 'nequi', antes: null, despues: '2000.00' },
];
const que = (
  tipo: 'abierta' | 'descuadrada' | 'cerrada',
  referencia: string | null,
  cambios = FALTA,
) => contar(movimientoDe({ tipo: `folios.caja-${tipo}`, detalle: { referencia, cambios } })).que;
const lineas = (cambios: readonly Cambio[]) =>
  detallesDe(movimientoDe({ tipo: 'folios.caja-cerrada', detalle: { cambios } }), HOY).map((l) =>
    l.replace(/\u00a0/g, ' '),
  );

describe('la caja de cada turno (#97)', () => {
  it('dice si es la propia o la de otra persona', () => {
    expect(que('abierta', null, [])).toBe('abrió su caja');
    expect(que('descuadrada', 'Luis Pérez')).toBe('contó su caja y no cuadró');
    expect(que('cerrada', 'Luis Pérez', [])).toBe('cerró su caja y todo cuadró');
    expect(que('cerrada', 'Laura Gómez')).toBe('cerró la caja de Laura Gómez con diferencias');
  });

  it('dice cuánto faltó o sobró en cada medio, y por qué', () => {
    expect(lineas(FALTA)).toEqual([
      expect.stringMatching(/^Efectivo: faltaron \$ 5\.000$/),
      'Efectivo, por qué: se dio mal un cambio',
      expect.stringMatching(/^Nequi: sobraron \$ 2\.000$/),
    ]);
    expect(lineas([{ campo: 'baseCaja', de: null, antes: null, despues: '200000.00' }])).toEqual([
      expect.stringMatching(/^Empezó con: \$ 200\.000$/),
    ]);
  });
});

describe('el cierre del día (#109)', () => {
  it('dice quién lo cerró y desde qué noche hasta cuál', () => {
    const cambio = (campo: 'desde' | 'hasta', despues: string) => ({
      ...{ campo, de: null, antes: null, despues },
    });
    const cierre = movimientoDe({
      tipo: 'cierre.dia-cerrado',
      detalle: { cambios: [cambio('desde', '2026-12-20'), cambio('hasta', '2026-12-21')] },
    });
    expect(contar(cierre).que).toBe('cerró el día');
    expect(detallesDe(cierre, HOY)).toEqual([
      expect.stringMatching(/^Primera noche: .*20/),
      expect.stringMatching(/^Última noche: .*21/),
    ]);
  });
});
