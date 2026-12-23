import { Dinero } from '@gesthor/dominio';
import { beforeEach, describe, expect, it } from 'vitest';
import { armar, codigo, enA, enB, ordenId, TOTAL } from './apoyo-ordenes';

let t: ReturnType<typeof armar>;
beforeEach(() => {
  t = armar();
});

describe('confirmar el pago', () => {
  it('aprobado: la orden queda pagada y se registra una sola vez', async () => {
    await t.conPago();
    t.responde();
    for (const id of ['tx-1', 'tx-1', null]) {
      const r = await t.confirmar.ejecutar(enA, ordenId, id);
      expect(r).toMatchObject({
        valor: { orden: { estado: 'pagada', vigencia: null, pagos: [{ estado: 'aprobado' }] } },
      });
    }
    expect(t.eventos).toMatchObject([
      {
        tipo: 'cobros.orden-pagada',
        carga: { ordenId, plan: 'Esencial', total: TOTAL, modo: 'prueba' },
      },
    ]);
  });

  it('un monto distinto no paga nada y avisa', async () => {
    await t.conPago();
    t.responde({ monto: Dinero.dePesos(1_500n) });
    for (const id of ['tx-1', 'tx-1']) await t.confirmar.ejecutar(enA, ordenId, id);
    expect(t.orden()).toMatchObject({ estado: 'pendiente', pagos: [{ estado: 'creado' }] });
    expect(t.alertas).toEqual(['Pago de un plan: monto-distinto']);
  });

  it('el pago de otra orden no sirve para esta', async () => {
    await t.conPago();
    t.responde({ referencia: 'gta-9' });
    const r = await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    expect(codigo(r)).toBe('pago.de_otra_orden');
    expect(t.orden()?.estado).toBe('pendiente');
  });

  it('si la pasarela no contesta o no la conoce, todo sigue como estaba', async () => {
    await t.conPago();
    expect(codigo(await t.confirmar.ejecutar(enA, ordenId, 'tx-9'))).toBe('ok');
    t.estado.caida = true;
    expect(codigo(await t.confirmar.ejecutar(enA, ordenId, 'tx-1'))).toBe('ok');
    expect(t.errores).toHaveLength(1);
    expect(t.orden()?.pagos[0]?.estado).toBe('creado');
  });

  it('sin transacción conocida no le pregunta a nadie', async () => {
    await t.conPago();
    await t.confirmar.ejecutar(enA, ordenId, null);
    expect(t.estado.consultas).toBe(0);
    expect(codigo(await t.confirmar.ejecutar(enB, ordenId, 'tx-1'))).toBe('orden.no_encontrada');
  });

  it('dos cobros de la misma orden: avisa que hay que devolver uno; devuelto uno, sigue pagada', async () => {
    await t.conPago();
    t.pasan(31);
    await t.abrir.ejecutar(enA, ordenId);
    t.responde();
    t.responde({ id: 'tx-2', referencia: 'gta-2' });
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    await t.confirmar.ejecutar(enA, ordenId, 'tx-2');
    expect(t.alertas).toEqual(['Pago de un plan: se cobró de más y hay que devolverlo']);
    t.responde({ id: 'tx-2', referencia: 'gta-2', estado: 'anulado' });
    await t.confirmar.ejecutar(enA, ordenId, 'tx-2');
    expect(t.orden()?.estado).toBe('pagada');
    t.responde({ estado: 'anulado' });
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    expect(t.orden()?.estado).toBe('anulada');
    expect(t.eventos.map((e) => e.tipo)).toEqual(['cobros.orden-pagada', 'cobros.orden-anulada']);
  });
});
