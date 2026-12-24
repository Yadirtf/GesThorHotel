import { describe, expect, it } from 'vitest';
import { describirEvento } from '../../../src/modulos/auditoria/dominio/describir-evento';

const nombres = { modulo: () => null, companias: new Map(), porId: new Map() };
const HECHO = { numero: 1042, huespedId: null, pago: '60000.00', medio: 'efectivo', cuenta: 2 };

describe('describir una devolución (#236)', () => {
  it('registrada: cuánto, cómo y de qué cuenta', () => {
    expect(describirEvento('folios.devolucion-registrada', HECHO, nombres)).toMatchObject({
      referencia: '1042',
      cambios: [
        { campo: 'pago', antes: null, despues: '60000.00' },
        { campo: 'medio', antes: null, despues: 'efectivo' },
        { campo: 'cuenta', antes: null, despues: '2' },
      ],
    });
  });

  it('anulada: lo que ya no cuenta va en «antes», y dice por qué', () => {
    const carga = { ...HECHO, cuenta: 1, motivoAnulacion: 'no-recibido' };
    expect(describirEvento('folios.devolucion-anulada', carga, nombres).cambios).toMatchObject([
      { campo: 'pago', antes: '60000.00', despues: null },
      { campo: 'medio', antes: 'efectivo', despues: null },
      { campo: 'motivoAnulacion', despues: 'no-recibido' },
    ]);
  });
});
