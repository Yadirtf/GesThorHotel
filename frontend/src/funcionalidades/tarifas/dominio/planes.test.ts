import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { cuentaConPlan } from './planes';
import { leerAjustes } from './validar-plan';

const pesos = (n: bigint) => Dinero.dePesos(n);

describe('la cuenta de una noche con un plan', () => {
  it('descuenta en pesos enteros y después suma por persona', () => {
    const r = cuentaConPlan(pesos(99_999n), { suplemento: pesos(20_000n), descuento: 15 }, 3);
    expect([r.baja, r.sube, r.total].map((m) => m?.aTexto())).toEqual([
      '15000.00',
      '60000.00',
      '144999.00',
    ]);
  });

  it('el descuento nunca baja la noche del precio mínimo, y dice lo que de verdad bajó', () => {
    const r = cuentaConPlan(pesos(1_500n), { suplemento: null, descuento: 50 }, 2);
    expect([r.baja?.aTexto(), r.sube, r.total.aTexto()]).toEqual(['500.00', null, '1000.00']);
  });
});

describe('leer lo escrito de un plan', () => {
  it.each([
    ['', ''],
    ['0', '00'],
  ])('«%s» y «%s» es no haber escrito nada', (suplemento, descuento) => {
    const r = leerAjustes({ suplemento, descuento });
    expect(r.ok || Object.keys(r.error)).toEqual(['ajustes']);
  });

  it('acepta los límites y rechaza lo que se pasa', () => {
    expect(leerAjustes({ suplemento: '1000000', descuento: '50' }).ok).toBe(true);
    const r = leerAjustes({ suplemento: '1000001', descuento: '51' });
    expect(r.ok || Object.keys(r.error)).toEqual(['suplemento', 'descuento']);
  });
});
