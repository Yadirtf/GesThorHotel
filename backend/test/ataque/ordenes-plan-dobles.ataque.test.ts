import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { hotelDe } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  abrir,
  confirmar,
  duenaNueva,
  hechosDe,
  orden,
  ordenConPago,
  pagar,
  pagoDe,
  pagoDeHace,
  publicarVenta,
  rechaza,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Que un hotel no pague dos veces lo mismo sin que nadie se entere (#75, ADR-0021 §4 y «Consecuencias»). */
let venta: Venta;
let t: string;

usarIpsDesde(205);
beforeAll(async () => {
  await quitarOperadores();
  venta = await publicarVenta();
});
beforeEach(async () => {
  t = await duenaNueva();
});
afterAll(async () => {
  await quitarOperadores();
});

/** El segundo pago se aprobó y después se devolvió. */
async function anular(ordenId: string, referencia: string): Promise<void> {
  for (const [tabla, columna, id, estado] of [
    ['pagos_plan', 'referencia', referencia, "'aprobado', transaccion_id = 'devuelta'"],
    ['ordenes_plan', 'id', ordenId, "'pagada'"],
    ['pagos_plan', 'referencia', referencia, "'anulado'"],
    ['ordenes_plan', 'id', ordenId, "'anulada'"],
  ] as const)
    await consultar(`UPDATE ${tabla} SET estado = ${estado} WHERE ${columna} = $1`, [id]);
}

describe('dos pagos de una orden', () => {
  it('dos pagos de la misma orden cobrados: queda pagada una vez y se avisa', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    await confirmar(t, ordenId, transaccion('DECLINED', referencia));
    const segunda = await abrir(t, ordenId);
    expect(segunda).not.toBe(referencia);
    const desde = registroDesde().length;
    await confirmar(t, ordenId, transaccion('APPROVED', segunda));
    const r = await confirmar(t, ordenId, transaccion('APPROVED', referencia));
    expect(r.json?.estado).toBe('pagada');
    expect(await hechosDe(ordenId)).toEqual(['cobros.orden-pagada']);
    await expect.poll(() => registroDesde(desde)).toMatch(/hay que devolverlo/);
  });

  // ADR-0021 §4: «no se abre otro si hay uno en proceso». El pago viejo se hizo antes de vencer y sigue en proceso.
  it('con un pago anterior en proceso no se entrega el enlace de otro', async () => {
    const ordenId = await orden(t, venta);
    const vieja = await pagoDeHace(hotelDe(t).empresaId, ordenId, 31);
    const nueva = await abrir(t, ordenId);
    expect(nueva).not.toBe(vieja);
    await confirmar(t, ordenId, transaccion('PENDING', vieja));
    const vista = await ver(t, ordenId);
    expect.soft(pagoDe(vista), 'la pantalla debe ver el pago en proceso').toMatchObject({
      estado: 'pendiente',
    });
    rechaza(await pagar(t, ordenId), 409, 'otro enlace', 'pago.en_proceso');
  });

  it('cobrar una orden ya anulada avisa que hay que devolver ese dinero', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    await confirmar(t, ordenId, transaccion('DECLINED', referencia));
    const segunda = await abrir(t, ordenId);
    // wompi-falso.ts da un id por estado: la anulación de una aprobada no se puede simular con el mismo id.
    await anular(ordenId, segunda);
    expect((await ver(t, ordenId)).json?.estado).toBe('anulada');
    const desde = registroDesde().length;
    const r = await confirmar(t, ordenId, transaccion('APPROVED', referencia));
    expect(r.json).toMatchObject({ estado: 'anulada', pago: { estado: 'aprobado' } });
    await expect
      .poll(() => registroDesde(desde), { timeout: 3000 })
      .toMatch(/"alerta":"Pago de un plan/);
  });
});
