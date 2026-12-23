import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ordenReal, vigenciaDe } from './apoyo-activar-plan';
import { avisar } from './apoyo-avisos-wompi';
import { type Hotel, hotelDe } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  comoRol,
  duenaNueva,
  ordenConPago,
  publicarVenta,
  transaccion,
  type Venta,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** La vigencia y los módulos pagados (#82) para quien ya tiene SQL con un rol de la API: disparadores y permisos de 0035. */
const SIN_PERMISO = '42501';
let venta: Venta;
let hotel: Hotel;
let otro: Hotel;
let ana: string;

usarIpsDesde(95);
beforeAll(async () => {
  await quitarOperadores();
  venta = await publicarVenta();
  otro = hotelDe(await duenaNueva());
});
beforeEach(async () => {
  ana = await duenaNueva();
  hotel = hotelDe(ana);
});
afterAll(quitarOperadores);

const correr = (...sql: string[]) =>
  comoRol(
    'gesthor_app',
    hotel.empresaId,
    `SELECT set_config('app.sede_id', '${hotel.sedeId}', true), set_config('app.sedes', '{${hotel.sedeId}}', true),
            set_config('app.usuario_id', '${randomUUID()}', true)`,
    ...sql,
  );
const cambiar = (ordenId: string, cambio: string) =>
  `UPDATE ordenes_plan SET ${cambio} WHERE id = '${ordenId}'`;
const MES = `vigente_desde = current_date, vigente_hasta = current_date + 31`;

describe('la vigencia', () => {
  it('no se pone en una orden sin pagar, ni sin pago aprobado, ni al insertarla', async () => {
    const { ordenId, referencia } = await ordenReal(hotel, venta);
    const columnas = 'empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva';
    const valores = `'${hotel.empresaId}', '${randomUUID()}', ${venta.oferta}, '${venta.planId}', '2026-12-23', 1, 0`;
    for (const sentencias of [
      [cambiar(ordenId, MES)],
      [cambiar(ordenId, `estado = 'pagada', ${MES}`)],
      [
        `UPDATE pagos_plan SET estado = 'rechazado', transaccion_id = 'x' WHERE referencia = '${referencia}'`,
        cambiar(ordenId, `estado = 'pagada', ${MES}`),
      ],
      [
        `INSERT INTO ordenes_plan (${columnas}, vigente_desde, vigente_hasta) VALUES (${valores}, now(), now() + interval '9 years')`,
      ],
      [`INSERT INTO ordenes_plan (${columnas}, estado) VALUES (${valores}, 'pagada')`],
    ])
      expect(await correr(...sentencias), sentencias.join('; ')).toBe(SIN_PERMISO);
  });

  it('no sale de un pago de prueba, ni al pagar ni después', async () => {
    const { ordenId, referencia } = await ordenConPago(ana, venta);
    const aprobar = `UPDATE pagos_plan SET estado = 'aprobado', transaccion_id = 'x' WHERE referencia = '${referencia}'`;
    expect(await correr(aprobar, cambiar(ordenId, `estado = 'pagada', ${MES}`))).toBe(SIN_PERMISO);
    expect(
      await correr(aprobar, cambiar(ordenId, `estado = 'pagada'`), cambiar(ordenId, MES)),
    ).toBe(SIN_PERMISO);
    await avisar(transaccion('APPROVED', referencia));
    expect(await correr(cambiar(ordenId, MES))).toBe(SIN_PERMISO);
    expect(await correr(cambiar(ordenId, `estado = 'anulada', ${MES}`))).toBe(SIN_PERMISO);
    // El modo del pago tampoco se cambia.
    expect(
      await correr(`UPDATE pagos_plan SET modo = 'real' WHERE referencia = '${referencia}'`),
    ).toBe(SIN_PERMISO);
  });

  it('ya pagada no se alarga, acorta, corre ni quita, tampoco al anularla; y anulada no revive', async () => {
    const { ordenId, referencia } = await ordenReal(hotel, venta);
    await avisar(transaccion('APPROVED', referencia));
    const antes = await vigenciaDe(ordenId);
    expect(antes).toMatchObject({ estado: 'pagada', desde: expect.any(String) as string });
    for (const cambio of [
      `vigente_hasta = '2099-01-01'`,
      'vigente_hasta = vigente_hasta - 1',
      'vigente_desde = vigente_desde - 30',
      'vigente_desde = NULL, vigente_hasta = NULL',
      `estado = 'anulada', vigente_hasta = '2099-01-01'`,
      `estado = 'pendiente'`,
      `estado = 'pagada'`,
    ])
      expect(await correr(cambiar(ordenId, cambio)), cambio).toBe(SIN_PERMISO);
    const revivir = [cambiar(ordenId, `estado = 'anulada'`), cambiar(ordenId, `estado = 'pagada'`)];
    expect(await correr(...revivir)).toBe(SIN_PERMISO);
    expect(await vigenciaDe(ordenId)).toEqual(antes);
  });

  it('dos órdenes del hotel no se cruzan, y los demás roles no la escriben', async () => {
    const [a, b] = [await ordenReal(hotel, venta), await ordenReal(hotel, venta)];
    await avisar(transaccion('APPROVED', a.referencia));
    const aprobar = `UPDATE pagos_plan SET estado = 'aprobado', transaccion_id = 'x' WHERE referencia = '${b.referencia}'`;
    const pagar = cambiar(b.ordenId, `estado = 'pagada', ${MES}`);
    expect(await correr(aprobar, pagar)).toBe('23P01');
    expect(
      await correr(aprobar, cambiar(b.ordenId, `estado = 'pagada', vigente_desde = current_date`)),
    ).toBe('23514');
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      expect(await comoRol(rol, hotel.empresaId, cambiar(b.ordenId, MES)), rol).toBe(SIN_PERMISO);
  });

  it('una sede ajena no entra en la orden, ni una propia dos veces, ni cambia después', async () => {
    const { ordenId } = await ordenReal(hotel, venta);
    const cuelga = (orden: string, sede: string, numero: number) =>
      `INSERT INTO orden_plan_sedes (empresa_id, orden_id, numero, habitaciones, modulos, sede_id)
       VALUES ('${hotel.empresaId}', '${orden}', ${numero}, 20, '{spa}', '${sede}')`;
    expect(await correr(cuelga(ordenId, hotel.sedeId, 2))).toBe(SIN_PERMISO);
    expect(await correr(`UPDATE orden_plan_sedes SET sede_id = '${otro.sedeId}'`)).toBe(
      SIN_PERMISO,
    );
    const id = randomUUID();
    const nueva = `INSERT INTO ordenes_plan (empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva)
      VALUES ('${hotel.empresaId}', '${id}', ${venta.oferta}, '${venta.planId}', '2026-12-23', 1, 0)`;
    expect(await correr(nueva, cuelga(id, otro.sedeId, 1))).toBe('23503');
    const repetida = [cuelga(id, hotel.sedeId, 1), cuelga(id, hotel.sedeId, 2)];
    expect(await correr(nueva, ...repetida)).toBe('23505');
  });
});

describe('los módulos pagados', () => {
  const otorgar = (empresa: string, sede: string, ref: string, origen = 'suscripcion') =>
    `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, pago_ref)
     VALUES ('${empresa}', '${sede}', 'servicios', 'otorgar', '${origen}', now(), now() + interval '1 day', ${ref})`;

  it('no se escriben en otra empresa o sede, sin referencia, dos veces ni disfrazados de regalo', async () => {
    const { ordenId } = await ordenReal(hotel, venta);
    const [mia, suya] = [hotel.empresaId, otro.empresaId];
    const ref = `'${ordenId}'`;
    expect(await correr(otorgar(suya, otro.sedeId, ref))).toBe(SIN_PERMISO);
    expect(await correr(otorgar(mia, otro.sedeId, ref))).toBe(SIN_PERMISO);
    expect(await correr(otorgar(mia, hotel.sedeId, 'NULL'))).toBe('23514');
    expect(await correr(otorgar(mia, hotel.sedeId, ref, 'regalo'))).toBe('23514');
    const dos = [otorgar(mia, hotel.sedeId, ref), otorgar(mia, hotel.sedeId, ref)];
    expect(await correr(...dos)).toBe('23505');
    for (const sql of [
      'DELETE FROM movimientos_derecho',
      `UPDATE movimientos_derecho SET vence_en = NULL`,
    ])
      expect(await correr(sql), sql).toBe(SIN_PERMISO);
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      expect(await comoRol(rol, mia, otorgar(mia, hotel.sedeId, ref)), rol).toBe(SIN_PERMISO);
  });
});
