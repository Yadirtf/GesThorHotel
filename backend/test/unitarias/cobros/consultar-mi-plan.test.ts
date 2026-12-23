import { describe, expect, it } from 'vitest';
import type { Fecha } from '@gesthor/dominio';
import { ConsultarMiPlan } from '../../../src/modulos/cobros/aplicacion/consultar-mi-plan';
import type { Vigencia } from '../../../src/modulos/cobros/dominio/vigencia';
import { armar, enA, ordenId, pedido, TOTAL } from './apoyo-ordenes';

const VIGENCIA: Vigencia = { desde: '2026-12-23' as Fecha, hasta: '2027-01-23' as Fecha };

/** Lo que ve el hotel de A a esa hora, con una orden pagada que dio esa vigencia. */
async function miPlan(vigencia: Vigencia | null, hora = '2026-12-23T15:00:00Z') {
  const a = armar();
  await a.crear.ejecutar(enA, pedido);
  const orden = a.orden()!;
  const contratada = {
    ...orden,
    vigencia,
    modulosDelPlan: ['lavanderia'],
    sedes: orden.sedes.map((s) => ({ ...s, modulos: ['servicios'] })),
  };
  const lector = {
    leer: () => Promise.resolve({ contratada, ordenEnProceso: ordenId, ultimoPago: null }),
  };
  return new ConsultarMiPlan(lector, a.pasarela, { ahora: () => new Date(hora) }).ejecutar(enA);
}

describe('mi plan (#82)', () => {
  it('dice hasta qué día cubre y junta los módulos del plan con los sumados', async () => {
    const { plan, ordenEnProceso } = await miPlan(VIGENCIA);
    expect(plan).toMatchObject({
      estado: 'vigente',
      desde: '2026-12-23',
      ultimoDia: '2027-01-22',
      sedes: [{ habitaciones: 20, modulos: ['lavanderia', 'servicios'] }],
    });
    expect(plan?.total.aTexto()).toBe(TOTAL.aTexto());
    expect(ordenEnProceso).toBe(ordenId);
  });

  it('el último día sigue vigente hasta la medianoche de Colombia', async () => {
    expect((await miPlan(VIGENCIA, '2027-01-23T04:59:59Z')).plan?.estado).toBe('vigente');
    expect((await miPlan(VIGENCIA, '2027-01-23T05:00:00Z')).plan?.estado).toBe('vencido');
  });

  it('una orden que no activó nada no es un plan', async () => {
    expect((await miPlan(null)).plan).toBeNull();
  });
});
