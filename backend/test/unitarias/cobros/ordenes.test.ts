import { beforeEach, describe, expect, it } from 'vitest';
import { IDS } from '../../integracion/rls/conexion-como-app';
import { armar, codigo, enA, enB, ordenId, pedido } from './apoyo-ordenes';

let t: ReturnType<typeof armar>;
beforeEach(() => {
  t = armar();
});

describe('crear la orden', () => {
  it('el núcleo pone el precio, y repetir el pedido devuelve la misma', async () => {
    const r = await t.crear.ejecutar(enA, pedido);
    expect(r).toMatchObject({ ok: true, valor: { ofertaNumero: 1, estado: 'pendiente' } });
    expect(t.orden()?.total.aTexto()).toBe('142800.00');
    await t.crear.ejecutar(enA, pedido);
    expect(t.ordenes.size).toBe(1);
  });

  it('un reintento sirve aunque ya haya otra oferta; un pedido nuevo con la vieja, no', async () => {
    await t.crear.ejecutar(enA, pedido);
    t.vende.numero = 2;
    expect(codigo(await t.crear.ejecutar(enA, pedido))).toBe('ok');
    const otras = { sedes: [{ sedeId: IDS.sedeA1, habitaciones: 5, modulos: [] }] };
    for (const otro of [{ ordenId: IDS.sedeA2 }, otras].map((o) => ({ ...pedido, ...o }))) {
      expect(codigo(await t.crear.ejecutar(enA, otro))).toBe('orden.oferta_cambio');
    }
  });

  it('el mismo id con otro plan no cambia la orden', async () => {
    await t.crear.ejecutar(enA, pedido);
    const sedes = [{ sedeId: IDS.sedeA1, habitaciones: 90, modulos: [] }];
    const r = await t.crear.ejecutar(enA, { ...pedido, sedes });
    expect(codigo(r)).toBe('orden.id_en_uso');
    expect(t.orden()?.sedes).toEqual([{ sedeId: IDS.sedeA1, habitaciones: 20, modulos: [] }]);
  });

  it('dice qué está mal en el plan, y sin llaves o sin oferta no se crea nada', async () => {
    const malo = await t.crear.ejecutar(enA, { ...pedido, planId: IDS.sedeA1 });
    expect(malo).toMatchObject({
      error: { codigo: 'orden.plan_invalido', mensaje: 'Ese plan ya no se ofrece' },
    });
    expect(codigo(await t.cerrado.ejecutar(enA, pedido))).toBe('cobro.cerrado');
    t.vende.numero = null;
    expect(codigo(await t.crear.ejecutar(enA, pedido))).toBe('orden.oferta_cambio');
    expect(t.ordenes.size).toBe(0);
  });
});

describe('abrir el pago', () => {
  it('reutiliza el que sigue vivo y abre otro cuando vence', async () => {
    await t.conPago();
    t.pasan(20);
    expect(await t.abrir.ejecutar(enA, ordenId)).toMatchObject({
      valor: {
        enlace: expect.stringMatching(/gta-1$/) as string,
        venceEn: new Date('2026-12-23T15:30:00Z'),
      },
    });
    t.pasan(9);
    expect(await t.abrir.ejecutar(enA, ordenId)).toMatchObject({
      valor: { enlace: expect.stringMatching(/gta-1$/) as string },
    });
    t.pasan(1);
    expect(await t.abrir.ejecutar(enA, ordenId)).toMatchObject({
      valor: { enlace: expect.stringMatching(/gta-2$/) as string },
    });
  });

  it('con precios nuevos no se abre otro, pero el que está vivo se puede terminar', async () => {
    await t.conPago();
    t.vende.numero = 2;
    expect(codigo(await t.abrir.ejecutar(enA, ordenId))).toBe('ok');
    t.pasan(31);
    expect(codigo(await t.abrir.ejecutar(enA, ordenId))).toBe('orden.oferta_cambio');
  });

  it('un pago anterior que sigue en proceso no deja abrir otro, y se vuelve a preguntar por él', async () => {
    await t.conPago();
    t.pasan(31);
    await t.abrir.ejecutar(enA, ordenId);
    t.responde({ estado: 'pendiente' });
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    expect(codigo(await t.abrir.ejecutar(enA, ordenId))).toBe('pago.en_proceso');
    t.responde();
    await t.confirmar.ejecutar(enA, ordenId, null);
    expect(t.orden()?.estado).toBe('pagada');
  });

  it('no abre uno con otro en proceso, ni con la orden pagada, ni en la orden de otro hotel', async () => {
    await t.conPago();
    t.responde({ estado: 'pendiente' });
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    expect(codigo(await t.abrir.ejecutar(enA, ordenId))).toBe('pago.en_proceso');
    t.responde();
    await t.confirmar.ejecutar(enA, ordenId, null);
    expect(codigo(await t.abrir.ejecutar(enA, ordenId))).toBe('orden.cerrada');
    expect(codigo(await t.abrir.ejecutar(enB, ordenId))).toBe('orden.no_encontrada');
  });
});
