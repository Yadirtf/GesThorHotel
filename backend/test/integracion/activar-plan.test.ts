/** Del pago real a los módulos encendidos (#82), sobre la base real con gesthor_app y RLS. */
import type { Fecha } from '@gesthor/dominio';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  abrirReal,
  activarCon,
  miPlan,
  movimientosDe,
  realConServicios,
  TOTAL,
} from './apoyo-activar-plan';
import { s } from './apoyo-habitaciones';
import { alertas, ordenes, prepararCobros } from './apoyo-ordenes-plan';

const activar = activarCon(ordenes);
let c: Awaited<ReturnType<typeof prepararCobros>>;
beforeAll(async () => {
  c = await prepararCobros();
});

const abierta = () => abrirReal(c);
const estrenar = async () => void (await c.conPago());
const movimientos = () => movimientosDe(c.hotel.empresaId);
const conServicios = () => realConServicios(c);

describe('pagar de verdad', () => {
  it('deja el plan un mes, y «mi plan» lo muestra solo a su hotel', async () => {
    await estrenar();
    const o = await abierta();
    expect(await miPlan.ejecutar(c.hotel)).toEqual({
      plan: null,
      ordenEnProceso: o.ordenId,
      ultimoPago: null,
    });
    await o.resuelve('aprobado');
    expect(await miPlan.ejecutar(c.hotel)).toEqual({
      plan: {
        nombre: 'Esencial',
        estado: 'vigente',
        desde: '2026-12-23',
        ultimoDia: '2027-01-22',
        total: TOTAL,
        sedes: o.sedes,
      },
      ordenEnProceso: null,
      ultimoPago: null,
    });
    expect(await miPlan.ejecutar(c.otro)).toEqual({
      plan: null,
      ordenEnProceso: null,
      ultimoPago: null,
    });
    await o.resuelve('anulado');
    expect(await miPlan.ejecutar(c.hotel)).toMatchObject({
      plan: null,
      ultimoPago: { ordenId: o.ordenId, resultado: 'devuelto' },
    });
  });

  it('dos planes cobrados a la vez: uno activa, el otro queda para devolver', async () => {
    await estrenar();
    const varias = [await abierta(), await abierta(), await abierta()];
    const antes = alertas.length;
    await Promise.all(varias.map((o) => o.resuelve('aprobado')));
    const leidas = await Promise.all(varias.map((o) => ordenes.leer(c.hotel, o.ordenId)));
    expect(leidas.map((o) => o?.estado)).toEqual(Array(3).fill('pagada'));
    expect(leidas.filter((o) => o?.vigencia)).toHaveLength(1);
    expect(alertas.slice(antes)).toHaveLength(2);
    const sinUsar = leidas.filter((o) => !o?.vigencia).map((o) => o?.ordenId);
    const { ultimoPago } = await miPlan.ejecutar(c.hotel);
    if (ultimoPago) {
      expect(ultimoPago.resultado).toBe('sin-usar');
      expect(sinUsar).toContain(ultimoPago.ordenId);
    }
  });

  it('la base tampoco deja dos planes a la vez, ni una vigencia sin pago real o cambiada', async () => {
    await estrenar();
    const [a, b] = [await abierta(), await abierta()];
    await a.resuelve('aprobado');
    const poner = (ordenId: string, desde: string, hasta: string) =>
      s.admin.pool.query(
        `UPDATE ordenes_plan SET vigente_desde = $2, vigente_hasta = $3 WHERE id = $1`,
        [ordenId, desde, hasta],
      );
    await expect(poner(a.ordenId, '2026-12-23', '2030-01-01')).rejects.toThrow(/cobros: /);
    await expect(poner(b.ordenId, '2026-12-23', '2027-01-23')).rejects.toThrow(/cobros: /);
    await b.resuelve('aprobado');
    await expect(poner(b.ordenId, '2028-01-01', '2028-02-01')).rejects.toThrow(/cobros: /);
    const { ordenId } = await abierta();
    const { hotel } = c;
    const dePrueba = await c.conPago();
    await s.admin.pool.query(
      `UPDATE pagos_plan SET estado = 'aprobado', transaccion_id = 'tx-de-prueba' WHERE orden_id = $1`,
      [dePrueba.ordenId],
    );
    await expect(
      s.admin.pool.query(
        `UPDATE ordenes_plan SET estado = 'pagada', vigente_desde = '2026-12-23', vigente_hasta = '2027-01-23'
          WHERE id = $1`,
        [dePrueba.ordenId],
      ),
    ).rejects.toThrow(/la vigencia sale de un pago real/);
    await expect(
      ordenes.cambiar(hotel, ordenId, (o) =>
        o.cambiarEstado('pagada', { desde: '2026-12-23' as Fecha, hasta: '2027-01-23' as Fecha }),
      ),
    ).rejects.toThrow();
  });
});

describe('encender y apagar los módulos', () => {
  it('avisos repetidos, a la vez y con la devolución de por medio terminan apagados', async () => {
    const o = await conServicios();
    await o.resuelve('aprobado');
    const correr = () => o.activar.ejecutar(c.hotel, o.ordenId);
    await Promise.all([correr(), correr(), correr()]);
    const encendidos = await movimientos();
    expect(encendidos.map((m) => m.tipo)).toEqual(['otorgar', 'otorgar']);
    expect(new Set(encendidos.map((m) => m.sede_id))).toEqual(new Set(c.hotel.sedesPermitidas));
    await o.resuelve('anulado');
    await Promise.all([correr(), correr()]);
    expect((await movimientos()).map((m) => m.tipo)).toEqual([
      'otorgar',
      'otorgar',
      'revocar',
      'revocar',
    ]);
  });

  it('una prueba no enciende nada', async () => {
    const { ordenId } = await c.conPago();
    await activar.ejecutar(c.hotel, ordenId);
    expect(await movimientos()).toEqual([]);
  });
});
