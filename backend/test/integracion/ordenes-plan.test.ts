/** Órdenes y pagos del plan (#75) sobre la base real, con gesthor_app y RLS. */
import { randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { codigo, s } from './apoyo-habitaciones';
import {
  abrir,
  alertas,
  aprobada,
  confirmar,
  crear,
  eventos,
  ordenes,
  prepararCobros,
} from './apoyo-ordenes-plan';

let c: Awaited<ReturnType<typeof prepararCobros>>;
beforeAll(async () => {
  c = await prepararCobros();
});

describe('órdenes y pagos en la base', () => {
  it('el mismo pedido a la vez deja una orden, con sus sedes y su precio', async () => {
    const p = c.pedido();
    const varias = await Promise.all([1, 2, 3].map(() => crear.ejecutar(c.hotel, p)));
    expect(varias.map(codigo)).toEqual(['ok', 'ok', 'ok']);
    const orden = await ordenes.leer(c.hotel, p.ordenId);
    // 20 × 6.000 y el mínimo de 99.000, más IVA.
    expect(orden).toMatchObject({
      planNombre: 'Esencial',
      sedes: p.sedes,
      estado: 'pendiente',
      pagos: [],
    });
    expect(orden?.total.aTexto()).toBe('260610.00');
    expect(await ordenes.leer(c.otro, p.ordenId)).toBeNull();
  });

  it('dos pestañas a la vez abren el mismo pago', async () => {
    const p = c.pedido();
    await crear.ejecutar(c.hotel, p);
    const r = await Promise.all([1, 2, 3, 4].map(() => abrir.ejecutar(c.hotel, p.ordenId)));
    const enlaces = new Set(r.map((x) => (x.ok ? x.valor.enlace : 'mal')));
    expect(enlaces.size).toBe(1);
    expect(codigo(await abrir.ejecutar(c.otro, p.ordenId))).toBe('orden.no_encontrada');
  });

  it('avisos a la vez del mismo pago la dejan pagada una vez, con un solo hecho', async () => {
    const { ordenId, referencia, total } = await c.conPago();
    const tx = aprobada(referencia, total);
    const r = await Promise.all([1, 2, 3, 4].map(() => confirmar.ejecutar(c.hotel, ordenId, tx)));
    expect(r.map((x) => (x.ok ? x.valor.orden.estado : 'mal'))).toEqual(Array(4).fill('pagada'));
    expect(await eventos(ordenId)).toEqual([
      {
        tipo: 'cobros.orden-pagada',
        carga: { ordenId, plan: 'Esencial', total: '260610.00', modo: 'prueba' },
      },
    ]);
  });

  it('devuelto el pago, la orden queda anulada con su hecho, y no se le agregan sedes', async () => {
    const { ordenId, referencia, total } = await c.conPago();
    const tx = aprobada(referencia, total);
    await confirmar.ejecutar(c.hotel, ordenId, tx);
    aprobada(referencia, total, 'anulado', tx);
    await confirmar.ejecutar(c.hotel, ordenId, tx);
    expect((await ordenes.leer(c.hotel, ordenId))?.estado).toBe('anulada');
    expect((await eventos(ordenId)).map((e) => e.tipo)).toEqual([
      'cobros.orden-pagada',
      'cobros.orden-anulada',
    ]);
    await expect(
      s.admin.pool.query(
        `INSERT INTO orden_plan_sedes (empresa_id, orden_id, numero, habitaciones, modulos)
         SELECT empresa_id, id, 9, 5, '{}' FROM ordenes_plan WHERE id = $1`,
        [ordenId],
      ),
    ).rejects.toThrow(/no se le agregan sedes/);
  });

  it('dos referencias de una orden aprobadas a la vez: pagada una vez y se avisa', async () => {
    const { ordenId, referencia, total } = await c.conPago();
    const otra = `gta-${randomBytes(16).toString('hex')}`;
    await s.admin.pool.query(
      `INSERT INTO pagos_plan (empresa_id, referencia, orden_id, modo, creado_en, vence_en)
       SELECT empresa_id, $2, id, 'prueba', now() - interval '1 hour', now() - interval '30 minutes'
         FROM ordenes_plan,
              (SELECT set_config('app.sede_id', $3, true), set_config('app.usuario_id', $4, true)) contexto
        WHERE id = $1`,
      [ordenId, otra, c.hotel.sedeActivaId, c.hotel.usuarioId],
    );
    const antes = alertas.length;
    await Promise.all(
      [referencia, otra].map((r) => confirmar.ejecutar(c.hotel, ordenId, aprobada(r, total))),
    );
    expect((await ordenes.leer(c.hotel, ordenId))?.estado).toBe('pagada');
    expect(await eventos(ordenId)).toHaveLength(1);
    expect(alertas.slice(antes)).toEqual(['Pago de un plan: se cobró de más y hay que devolverlo']);
  });

  it('con el pago de otro hotel no se paga la orden propia', async () => {
    const { referencia, total } = await c.conPago();
    const p = c.pedido(c.otro);
    await crear.ejecutar(c.otro, p);
    await abrir.ejecutar(c.otro, p.ordenId);
    const r = await confirmar.ejecutar(c.otro, p.ordenId, aprobada(referencia, total));
    expect(codigo(r)).toBe('pago.de_otra_orden');
    expect((await ordenes.leer(c.otro, p.ordenId))?.estado).toBe('pendiente');
  });
});
