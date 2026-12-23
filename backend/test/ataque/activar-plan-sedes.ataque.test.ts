import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { consultar, estados } from './apoyo-habitaciones';
import { type Hotel, hotelDe, sedeExtra } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  abrir,
  crear,
  cuantasOrdenes,
  duenaNueva,
  fotoOrden,
  orden,
  pagar,
  pedido,
  publicarVenta,
  rechaza,
  type Venta,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Se paga por todas las sedes activas del hotel y por ninguna más (#82): ni ajenas, ni repetidas, ni apagadas. */
const { hotelB } = inject('entorno');
let venta: Venta;
let ana: string;
let hotel: Hotel;

usarIpsDesde(10);
beforeAll(async () => {
  await quitarOperadores();
  venta = await publicarVenta();
});
beforeEach(async () => {
  ana = await duenaNueva();
  hotel = hotelDe(ana);
});
afterAll(quitarOperadores);

const con = (...sedes: unknown[]) =>
  pedido(ana, venta, {
    sedes: sedes.map((sedeId) => ({ sedeId, habitaciones: 20, modulos: [] })),
  });
const poner = (sedeId: string, estado: string) =>
  consultar('UPDATE sedes SET estado = $2 WHERE id = $1', [sedeId, estado]);

describe('al crear la orden', () => {
  it('sede ajena, inventada, repetida, inactiva, de menos o de más: 409, sin decir cuál existe', async () => {
    const { sedeId } = hotel;
    const playa = await sedeExtra(hotel.empresaId);
    const cerrada = await sedeExtra(hotel.empresaId, 'inactiva');
    const antes = await cuantasOrdenes();
    const respuestas = [];
    for (const sedes of [
      [sedeId],
      [playa],
      [sedeId, sedeId],
      [sedeId, sedeId.toUpperCase()],
      [sedeId, hotelB.sedeId],
      [sedeId, randomUUID()],
      [sedeId, cerrada],
      [hotelB.sedeId, hotelB.sedeSinRol],
      [sedeId, playa, cerrada],
      [sedeId, playa, hotelB.sedeId],
      [sedeId, playa, playa],
    ]) {
      const r = await crear(ana, con(...sedes));
      rechaza(r, 409, sedes.join(), 'orden.sedes_distintas');
      for (const id of [playa, cerrada, hotelB.sedeId]) expect(r.texto).not.toContain(id);
      respuestas.push(r.json?.mensaje);
    }
    expect(new Set(respuestas).size, 'el mismo mensaje para todas').toBe(1);
    expect(await cuantasOrdenes()).toBe(antes);
    // Control: las dos activas sí, en cualquier orden.
    expect((await crear(ana, con(playa, sedeId.toUpperCase()))).estado).toBe(200);
  });

  it('sin sedeId, nula o de otro tipo: 400', async () => {
    const antes = await cuantasOrdenes();
    for (const sedeId of [
      undefined,
      null,
      '',
      1,
      [hotel.sedeId],
      { id: 1 },
      "' OR 1=1--",
      '\u0000',
    ])
      rechaza(await crear(ana, con(sedeId)), 400, JSON.stringify(sedeId) ?? 'sin sede');
    expect(await cuantasOrdenes()).toBe(antes);
  });

  it('el mismo id con las sedes cambiadas de lugar no pasa por la misma orden', async () => {
    const playa = await sedeExtra(hotel.empresaId);
    const fila = (sedeId: string, habitaciones: number) => ({ sedeId, habitaciones, modulos: [] });
    const p = pedido(ana, venta, { sedes: [fila(hotel.sedeId, 20), fila(playa, 40)] });
    expect((await crear(ana, p)).estado).toBe(200);
    const cruzada = { ...p, sedes: [fila(playa, 20), fila(hotel.sedeId, 40)] };
    rechaza(await crear(ana, cruzada), 409, 'cruzada', 'orden.id_en_uso');
  });
});

describe('al pagar', () => {
  it('si las sedes cambiaron no hay enlace, aunque ya hubiera uno vivo', async () => {
    const ordenId = await orden(ana, venta);
    const playa = await sedeExtra(hotel.empresaId);
    rechaza(await pagar(ana, ordenId), 409, 'con una sede más', 'orden.sedes_distintas');
    await poner(playa, 'inactiva');
    await abrir(ana, ordenId);
    const antes = await fotoOrden(ordenId);
    await poner(playa, 'activa');
    rechaza(await pagar(ana, ordenId), 409, 'con el enlace vivo', 'orden.sedes_distintas');
    // Con una de las dos cerrada quedan tantas como las pagadas, pero no es la misma.
    await poner(hotel.sedeId, 'inactiva');
    const r = await pagar(ana, ordenId);
    expect([403, 409], r.texto).toContain(r.estado);
    expect(await fotoOrden(ordenId)).toEqual(antes);
  });

  it('una orden de antes de #82, sin sede, no se paga', async () => {
    const ordenId = randomUUID();
    await consultar(
      `INSERT INTO ordenes_plan (empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva)
       VALUES ($1, $2, $3, $4, '2026-12-23', 120000, 22800)`,
      [hotel.empresaId, ordenId, venta.oferta, venta.planId],
    );
    await consultar(
      `INSERT INTO orden_plan_sedes (empresa_id, orden_id, numero, habitaciones, modulos) VALUES ($1, $2, 1, 20, '{}')`,
      [hotel.empresaId, ordenId],
    );
    rechaza(await pagar(ana, ordenId), 409, 'sin sede', 'orden.sedes_distintas');
  });

  it('ocho órdenes del mismo hotel pagadas a la vez: un solo enlace', async () => {
    const ids = [];
    for (let i = 0; i < 8; i += 1) ids.push(await orden(ana, venta));
    const rs = await Promise.all(ids.map((id) => pagar(ana, id)));
    expect(estados(rs)).toEqual({ 200: 1, 409: 7 });
    for (const r of rs.filter((x) => x.estado === 409)) rechaza(r, 409, 'otra', 'pago.en_proceso');
    const [{ n } = { n: 0 }] = await consultar<{ n: number }>(
      'SELECT count(*)::int AS n FROM pagos_plan WHERE empresa_id = $1',
      [hotel.empresaId],
    );
    expect(n).toBe(1);
  });
});
