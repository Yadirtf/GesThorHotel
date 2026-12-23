import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { dia } from './apoyo-disponibilidad';
import { consultar, estados } from './apoyo-habitaciones';
import { type Llamar } from './apoyo-invitaciones';
import {
  archivado,
  conPlan,
  gerentes,
  porTurnos,
  rutaDe,
  sinFuga,
  vaciarPlanes,
} from './apoyo-planes';
import {
  choque,
  cruces,
  despedir,
  enVenta,
  pedido,
  piezas,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Planes a la vez (#79): vender mientras el plan cambia o se archiva. */
const { hotelA } = inject('entorno');
const { empresaId, sedeId: centro } = hotelA;
let alguien: () => Llamar;
let vende: () => Llamar;
let tipoId: string;

usarIpsDesde(94);
beforeAll(async () => {
  await restaurarHoteles();
  alguien = porTurnos(await gerentes(8));
  vende = porTurnos(await recepcionistas(8));
  ({ tipoId } = await enVenta(alguien(), 40));
});
beforeEach(vaciarPlanes);
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const aLaVez = (n: number, pedir: (i: number) => Promise<Respuesta>) =>
  Promise.all(Array.from({ length: n }, (_, i) => pedir(i)));
const limpias = (rs: readonly Respuesta[], posibles: readonly number[]) => {
  for (const r of rs) {
    expect(posibles, r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'carrera');
  }
};

/** Precio de cada noche de una reserva y su plan, como quedaron en la base. */
const guardada = (id: string) =>
  consultar<{ plan_id: string | null; precio: string }>(
    `SELECT DISTINCT r.plan_id, n.precio FROM reservas r JOIN noches_reserva n
       ON n.empresa_id = r.empresa_id AND n.reserva_id = r.id WHERE r.id = $1`,
    [id],
  );

describe('vender mientras cambia', () => {
  it('cada venta queda con el total que se dijo y con su plan, o no queda', async () => {
    const p = await conPlan(alguien());
    // 296.000: con 10 %. 236.000: con 35 %.
    const pedidos = Array.from({ length: 18 }, (_, i) =>
      pedido(tipoId, { planId: p.planId, totalVisto: i % 2 ? '296000.00' : '236000.00' }),
    );
    const rs = await aLaVez(20, (i) => {
      if (i === 8) return alguien()('PATCH', rutaDe(p.planId), { descuento: 35 });
      if (i === 14) return alguien()('POST', archivado(p.planId));
      return reservar(vende(), pedidos[i - (i > 8 ? 1 : 0) - (i > 14 ? 1 : 0)]);
    });
    limpias(rs, [200, 201, 204, 404, 409]);
    for (const { reservaId, totalVisto } of pedidos) {
      const filas = await guardada(reservaId);
      if (filas.length === 0) continue;
      const noche = totalVisto === '296000.00' ? '148000.00' : '118000.00';
      expect(filas).toEqual([{ plan_id: p.planId, precio: noche }]);
    }
    for (const v of await piezas(empresaId))
      expect([v.noches, v.estadias, v.eventos]).toEqual([2, 1, 1]);
    expect(await cruces()).toBe(0);
    choque(
      await reservar(vende(), pedido(tipoId, { planId: p.planId, totalVisto: '236000.00' })),
      'reserva.plan_no_disponible',
    );
  });

  it('archivado mientras una venta espera su turno: esa queda como se le dijo y ninguna más', async () => {
    const p = await conPlan(alguien());
    const admin = conectarBasePrueba();
    const cliente = await admin.pool.connect();
    const venta = pedido(tipoId, {
      planId: p.planId,
      totalVisto: '296000.00',
      entrada: dia(40),
      salida: dia(42),
    });
    try {
      await cliente.query('BEGIN');
      // El turno de reservas de la sede, tomado por otra venta que tarda.
      await cliente.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `reservas:${empresaId}:${centro}`,
      ]);
      const pendiente = reservar(vende(), venta);
      await new Promise((r) => setTimeout(r, 700));
      sinFuga(await alguien()('POST', archivado(p.planId)), 204, 'archivar');
      await cliente.query('COMMIT');
      // Como el precio y la estancia mínima (ADR-0017, punto 17), el plan se comprueba antes de tomar el turno.
      sinFuga(await pendiente, 201, 'la que esperaba');
      expect(await guardada(venta.reservaId)).toEqual([{ plan_id: p.planId, precio: '148000.00' }]);
      choque(
        await reservar(vende(), { ...venta, reservaId: randomUUID() }),
        'reserva.plan_no_disponible',
      );
    } finally {
      cliente.release();
      await admin.pool.end();
    }
  });

  it('el mismo id de reserva a la vez con planes distintos: una sola, y el reintento recibe esa', async () => {
    const a = await conPlan(alguien());
    const b = await conPlan(alguien());
    const base = pedido(tipoId, { reservaId: randomUUID(), totalVisto: '296000.00' });
    // a y b valen lo mismo: solo el plan los distingue.
    const planes = [a.planId, b.planId];
    const rs = await aLaVez(12, (i) => reservar(vende(), { ...base, planId: planes[i % 2] }));
    expect(estados(rs)).toEqual({ 201: 6, 409: 6 });
    const [fila] = await guardada(base.reservaId);
    const [suyo, otro] = fila!.plan_id === a.planId ? planes : [...planes].reverse();
    sinFuga(await alguien()('POST', archivado(suyo!)), 204, 'archivar el suyo');
    const reintento = await reservar(vende(), { ...base, planId: suyo!.toUpperCase() });
    sinFuga(reintento, 201, 'reintento con el plan ya archivado');
    for (const planId of [otro, null, undefined])
      choque(await reservar(vende(), { ...base, planId }), 'reserva.id_en_uso', String(planId));
    expect(await guardada(base.reservaId)).toEqual([fila]);
  });
});
