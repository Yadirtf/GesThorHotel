import { beforeAll, describe, expect, it } from 'vitest';
import { s } from './apoyo-habitaciones';
import { aprobada, confirmar, prepararCobros } from './apoyo-ordenes-plan';

let c: Awaited<ReturnType<typeof prepararCobros>>;
beforeAll(async () => {
  c = await prepararCobros();
});

describe('lo que la base no deja hacer', () => {
  it.each([
    ['pagada sin un pago aprobado', `UPDATE ordenes_plan SET estado = 'pagada' WHERE id = $1`],
    ['anulada sin haberse pagado', `UPDATE ordenes_plan SET estado = 'anulada' WHERE id = $1`],
    ['con otro precio', `UPDATE ordenes_plan SET subtotal = 1000 WHERE id = $1`],
    ['borrada', `DELETE FROM ordenes_plan WHERE id = $1`],
    ['con otras sedes', `UPDATE orden_plan_sedes SET habitaciones = 1 WHERE orden_id = $1`],
    ['con un pago que vence después', `UPDATE pagos_plan SET vence_en = now() WHERE orden_id = $1`],
  ])('ni el dueño de las tablas deja la orden %s', async (_caso, cambio) => {
    const { ordenId } = await c.conPago();
    await expect(s.admin.pool.query(cambio, [ordenId])).rejects.toThrow(/cobros: /);
  });

  it('un pago aprobado no retrocede ni cambia de transacción', async () => {
    const { ordenId, referencia, total } = await c.conPago();
    await confirmar.ejecutar(c.hotel, ordenId, aprobada(referencia, total));
    for (const cambio of [
      `estado = 'rechazado'`,
      `estado = 'pendiente'`,
      `transaccion_id = 'otra'`,
      `estado = 'anulado', transaccion_id = 'otra'`,
    ]) {
      await expect(
        s.admin.pool.query(`UPDATE pagos_plan SET ${cambio} WHERE referencia = $1`, [referencia]),
      ).rejects.toThrow(/el pago solo avanza/);
    }
  });

  it('gesthor_app no puede crear una orden ya pagada ni un pago ya aprobado', async () => {
    const { ordenId } = await c.conPago();
    const intentar = (texto: string) => s.app.pool.query(texto, [ordenId]);
    await expect(
      intentar(`INSERT INTO ordenes_plan (id, estado) VALUES ($1, 'pagada')`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      intentar(`INSERT INTO pagos_plan (orden_id, estado) VALUES ($1, 'aprobado')`),
    ).rejects.toThrow(/permission denied/);
  });
});
