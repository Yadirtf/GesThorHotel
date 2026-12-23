import { Dinero } from '@gesthor/dominio';
import { beforeEach, describe, expect, it } from 'vitest';
import { armar, enA, ordenId } from './apoyo-ordenes';

let t: ReturnType<typeof armar>;
beforeEach(async () => {
  t = armar();
  await t.conPago();
});

describe('atender un aviso de la pasarela', () => {
  it('confirma el pago de quien no volvió a la página, y repetirlo no cambia nada', async () => {
    t.responde();
    for (let i = 0; i < 3; i++) expect(await t.atender.ejecutar('tx-1')).toBe('atendido');
    expect(t.orden()).toMatchObject({ estado: 'pagada', pagos: [{ estado: 'aprobado' }] });
    expect(t.eventos).toHaveLength(1);
  });

  it('la pantalla y el aviso a la vez registran el pago una sola vez', async () => {
    t.responde();
    await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
    expect(await t.atender.ejecutar('tx-1')).toBe('atendido');
    expect(t.eventos).toHaveLength(1);
  });

  it('en desorden vale lo que la pasarela dice ahora, no lo que decía el aviso', async () => {
    t.responde({ estado: 'anulado' });
    await t.atender.ejecutar('tx-1');
    t.responde({ estado: 'aprobado' });
    expect(await t.atender.ejecutar('tx-1')).toBe('atendido');
    expect(t.orden()).toMatchObject({ pagos: [{ estado: 'anulado' }] });
  });

  it('un monto distinto no paga: avisa y no insiste', async () => {
    t.responde({ monto: Dinero.dePesos(1_500n) });
    expect(await t.atender.ejecutar('tx-1')).toBe('atendido');
    expect(t.orden()).toMatchObject({ estado: 'pendiente' });
    expect(t.alertas).toHaveLength(1);
  });

  it('si la pasarela aún la da en proceso pide insistir, y después paga', async () => {
    t.responde({ estado: 'pendiente' });
    expect(await t.atender.ejecutar('tx-1')).toBe('sin-respuesta');
    t.responde();
    expect(await t.atender.ejecutar('tx-1')).toBe('atendido');
    expect(t.orden()).toMatchObject({ estado: 'pagada' });
  });

  it('una referencia nuestra que no está en la base se avisa', async () => {
    t.responde({ referencia: 'gta-perdida' });
    expect(await t.atender.ejecutar('tx-1')).toBe('desconocido');
    expect(t.alertas).toEqual(['Pago de un plan sin dueño']);
  });

  it('una referencia ajena no toca nada', async () => {
    t.responde({ referencia: 'otra-tienda-7' });
    expect(await t.atender.ejecutar('tx-1')).toBe('desconocido');
    expect(t.orden()).toMatchObject({ estado: 'pendiente' });
  });

  it('pide reintentar si la pasarela aún no la conoce o no hay llaves', async () => {
    expect(await t.atender.ejecutar('tx-9')).toBe('sin-respuesta');
    t.responde();
    expect(await t.sinLlaves.ejecutar('tx-1')).toBe('sin-respuesta');
  });
});
