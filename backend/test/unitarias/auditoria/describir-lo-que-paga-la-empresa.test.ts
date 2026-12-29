import { describe, expect, it } from 'vitest';
import { describirEvento } from '../../../src/modulos/auditoria/dominio/describir-evento';

const ANDINOS = '0190a000-0000-7000-8000-000000000001';
const nombres = {
  modulo: () => null,
  companias: new Map([[ANDINOS, 'Andinos SAS']]),
  porId: new Map(),
};
const HECHO = { companiaId: ANDINOS, pagoId: 'x', pago: '60000.00', saldoEnSede: '0.00' };

describe('describir lo que paga una empresa (#101)', () => {
  it('un pago y una retención: de cuál empresa, cuánto y cómo', () => {
    const pago = describirEvento(
      'folios.pago-de-empresa-registrado',
      { ...HECHO, medio: 'nequi' },
      nombres,
    );
    expect(pago.referencia).toBe('Andinos SAS');
    expect(pago.cambios).toMatchObject([
      { campo: 'pago', antes: null, despues: '60000.00' },
      { campo: 'medio', antes: null, despues: 'nequi' },
    ]);
    const retuvo = { ...HECHO, retencion: 'reteica' };
    expect(describirEvento('folios.retencion-registrada', retuvo, nombres).cambios).toMatchObject([
      { campo: 'pago', despues: '60000.00' },
      { campo: 'retencion', despues: 'reteica' },
    ]);
  });

  it('anulados: lo que ya no cuenta va en «antes», y dice por qué', () => {
    const carga = { ...HECHO, retencion: 'reteica', motivoAnulacion: 'impuesto-equivocado' };
    expect(describirEvento('folios.retencion-anulada', carga, nombres).cambios).toMatchObject([
      { campo: 'pago', antes: '60000.00', despues: null },
      { campo: 'retencion', antes: 'reteica', despues: null },
      { campo: 'motivoAnulacion', despues: 'impuesto-equivocado' },
    ]);
  });
});
