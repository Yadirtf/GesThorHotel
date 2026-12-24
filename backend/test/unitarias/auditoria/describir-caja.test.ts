import { describe, expect, it } from 'vitest';
import { describirEvento } from '../../../src/modulos/auditoria/dominio/describir-evento';

const nombres = { modulo: () => null, companias: new Map(), porId: new Map([['m1', 'Laura']]) };

describe('describir la caja (#97)', () => {
  it('abierta: con cuánto', () => {
    expect(describirEvento('folios.caja-abierta', { base: '200000.00' }, nombres).cambios).toEqual([
      { campo: 'baseCaja', de: null, antes: null, despues: '200000.00' },
    ]);
  });

  it('cerrada: de quién, qué faltó o sobró en cada medio y por qué', () => {
    const diferencias = [{ medio: 'efectivo', valor: '-5000.00', motivo: 'gasto-o-retiro' }];
    const carga = { miembroId: 'm1', diferencias };
    expect(describirEvento('folios.caja-cerrada', carga, nombres)).toMatchObject({
      referencia: 'Laura',
      cambios: [
        { campo: 'diferenciaCaja', de: 'efectivo', despues: '-5000.00' },
        { campo: 'motivoCaja', de: 'efectivo', despues: 'gasto-o-retiro' },
      ],
    });
  });

  it('descuadrada no trae motivo; una carga que no se entiende se omite', () => {
    const diferencias = [{ medio: 'nequi', valor: '1.00' }, { medio: 3 }, null];
    const r = describirEvento('folios.caja-descuadrada', { diferencias }, nombres);
    expect(r).toMatchObject({ referencia: null, cambios: [{ campo: 'diferenciaCaja' }] });
    expect(r.cambios).toHaveLength(1);
  });
});
