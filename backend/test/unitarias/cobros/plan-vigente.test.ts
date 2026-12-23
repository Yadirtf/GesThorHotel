import { beforeEach, describe, expect, it } from 'vitest';
import { crearContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import { IDS } from '../../integracion/rls/conexion-como-app';
import { armar, codigo, enA, ordenId, pedido, TOTAL } from './apoyo-ordenes';

/** Un hotel tiene un solo plan a la vez y paga por todas sus sedes activas (#82). */
let t: ReturnType<typeof armar>;
beforeEach(() => {
  t = armar('real');
});
const OTRA = '88888888-8888-4888-8888-888888888888';
const otra = { ...pedido, ordenId: OTRA };
const pagarPrimera = async () => {
  await t.conPago();
  t.responde();
  await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
};
const conSedes = (...sedesPermitidas: string[]) => {
  const r = crearContextoEmpresa({ ...enA, sedesPermitidas });
  if (!r.ok) throw new Error(r.error.mensaje);
  return r.valor;
};

describe('la vigencia', () => {
  it('un pago real cubre un mes desde el día en que se confirma, en hora de Colombia', async () => {
    await t.conPago();
    t.responde();
    t.pasan(13 * 60 + 59); // 23:59 del 23 en Bogotá, ya 24 en UTC
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    expect(t.orden()?.vigencia).toEqual({ desde: '2026-12-23', hasta: '2027-01-23' });
  });

  it('un minuto después ya es el día siguiente', async () => {
    await t.conPago();
    t.responde();
    t.pasan(14 * 60);
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    expect(t.orden()?.vigencia?.desde).toBe('2026-12-24');
  });

  it('devuelto el pago, conserva los días que tuvo', async () => {
    await pagarPrimera();
    t.responde({ estado: 'anulado' });
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    expect(t.orden()).toMatchObject({ estado: 'anulada', vigencia: { desde: '2026-12-23' } });
  });

  it('un rechazo trae el motivo y no paga nada', async () => {
    await t.conPago();
    t.responde({ estado: 'rechazado', motivoRechazo: 'Fondos insuficientes' });
    expect(await t.confirmar.ejecutar(enA, ordenId, 'tx-1')).toMatchObject({
      valor: { orden: { estado: 'pendiente' }, motivoRechazo: 'Fondos insuficientes' },
    });
  });
});

describe('un solo plan a la vez', () => {
  it('con un plan activo no se paga otro; cuando termina, sí', async () => {
    await pagarPrimera();
    await t.crear.ejecutar(enA, otra);
    expect(codigo(await t.abrir.ejecutar(enA, OTRA))).toBe('orden.plan_vigente');
    t.pasan(31 * 24 * 60);
    expect(codigo(await t.abrir.ejecutar(enA, OTRA))).toBe('ok');
  });

  it('con otro pago en proceso o un enlace que sirve no se abre el segundo', async () => {
    await t.conPago();
    await t.crear.ejecutar(enA, otra);
    expect(codigo(await t.abrir.ejecutar(enA, OTRA))).toBe('pago.en_proceso');
    t.pasan(31);
    expect(codigo(await t.abrir.ejecutar(enA, OTRA))).toBe('ok');
  });

  it('si aun así se cobran dos, el segundo no activa nada y se avisa para devolverlo', async () => {
    await t.conPago();
    t.pasan(31);
    await t.crear.ejecutar(enA, otra);
    await t.abrir.ejecutar(enA, OTRA);
    t.responde();
    t.responde({ id: 'tx-2', referencia: 'gta-2', monto: TOTAL });
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    const r = await t.confirmar.ejecutar(enA, OTRA, 'tx-2');
    expect(r).toMatchObject({ valor: { orden: { estado: 'pagada', vigencia: null } } });
    expect(t.alertas).toEqual([
      'Pago de un plan: se cobró un segundo plan que no activó nada y hay que devolverlo',
    ]);
  });
});

describe('las sedes', () => {
  it.each([
    ['falta una activa', conSedes(IDS.sedeA1, IDS.sedeA2), pedido.sedes],
    ['una repetida', conSedes(IDS.sedeA1), [...pedido.sedes, ...pedido.sedes]],
    ['una ajena', enA, [{ ...pedido.sedes[0]!, sedeId: IDS.sedeB1 }]],
  ])('%s: no se crea', async (_caso, contexto, sedes) => {
    expect(codigo(await t.crear.ejecutar(contexto, { ...pedido, sedes }))).toBe(
      'orden.sedes_distintas',
    );
    expect(t.ordenes.size).toBe(0);
  });

  it('si cambian después de crear la orden, no se paga', async () => {
    await t.crear.ejecutar(enA, pedido);
    const conOtraSede = conSedes(IDS.sedeA1, IDS.sedeA2);
    expect(codigo(await t.abrir.ejecutar(conOtraSede, ordenId))).toBe('orden.sedes_distintas');
  });
});
