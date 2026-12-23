import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  type PagoEnCurso,
  resolverPago,
  type Transaccion,
} from '../../../src/modulos/cobros/dominio/pago';

const total = Dinero.dePesos(117_810n);
const pago = (cambios: Partial<PagoEnCurso> = {}): PagoEnCurso => ({
  estado: 'creado',
  transaccionId: null,
  orden: { estado: 'pendiente', total },
  otroAprobado: false,
  ...cambios,
});
const tx = (estado: Transaccion['estado'], cambios: Partial<Transaccion> = {}): Transaccion => ({
  id: 't-1',
  referencia: 'gta-1',
  estado,
  monto: total,
  motivoRechazo: null,
  ...cambios,
});
const pagada = { estado: 'pagada', total } as const;
const aprobado = pago({ estado: 'aprobado', transaccionId: 't-1', orden: pagada });

describe('resolver un pago con lo que dice la pasarela', () => {
  it.each([
    ['pendiente', 'pendiente'],
    ['rechazado', 'pendiente'],
    ['aprobado', 'pagada'],
    ['anulado', 'pendiente'],
  ] as const)('recién creado y %s: la orden queda %s', (estado, orden) => {
    expect(resolverPago(pago(), tx(estado))).toEqual({
      tipo: 'aplicar',
      pago: estado,
      orden,
      porDevolver: false,
    });
  });

  it('un rechazo que después se cobró cuenta como pagado', () => {
    const rechazado = pago({ estado: 'rechazado', transaccionId: 't-0' });
    expect(resolverPago(rechazado, tx('aprobado'))).toMatchObject({ orden: 'pagada' });
  });

  it('repetido o en desorden no cambia nada', () => {
    for (const estado of ['aprobado', 'pendiente', 'rechazado'] as const) {
      expect(resolverPago(aprobado, tx(estado))).toEqual({ tipo: 'sin-cambio' });
    }
  });

  it('una devolución anula la orden, salvo que otro pago la cubra', () => {
    expect(resolverPago(aprobado, tx('anulado'))).toMatchObject({ orden: 'anulada' });
    expect(resolverPago({ ...aprobado, otroAprobado: true }, tx('anulado'))).toMatchObject({
      orden: 'pagada',
    });
  });

  it('cobrar una orden que ya se devolvió queda señalado y no la revive', () => {
    const anulada = { estado: 'anulada', total } as const;
    expect(resolverPago(pago({ orden: anulada }), tx('aprobado'))).toMatchObject({
      orden: 'anulada',
      porDevolver: true,
    });
  });

  it('un intento viejo sobre un pago ya aprobado no avisa; otro cobro, sí', () => {
    const otra = { id: 't-2' };
    expect(resolverPago(aprobado, tx('rechazado', otra))).toEqual({ tipo: 'sin-cambio' });
    expect(resolverPago(aprobado, tx('aprobado', otra))).toMatchObject({ tipo: 'alerta' });
  });

  it('un segundo cobro de la misma orden queda señalado', () => {
    expect(resolverPago(pago({ orden: pagada, otroAprobado: true }), tx('aprobado'))).toMatchObject(
      {
        orden: 'pagada',
        porDevolver: true,
      },
    );
  });

  it.each([
    ['un centavo menos', Dinero.deCentavos(total.centavos - 1n)],
    ['otra moneda', null],
  ])('con %s no se aplica', (_caso, monto) => {
    expect(resolverPago(pago(), tx('aprobado', { monto }))).toEqual({
      tipo: 'alerta',
      motivo: 'monto-distinto',
    });
  });
});
