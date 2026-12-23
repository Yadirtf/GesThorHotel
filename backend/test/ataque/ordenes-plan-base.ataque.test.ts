import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consultar } from './apoyo-habitaciones';
import { type Hotel, hotelDe } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  comoRol,
  confirmar,
  duenaNueva,
  fotoOrden,
  ordenConPago,
  publicarVenta,
  transaccion,
  type Venta,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Órdenes y pagos (#75) para quien ya tiene SQL con un rol de la API: RLS, permisos y disparadores de 0033. */
let hotelA: Hotel;
let hotelB: Hotel;
const SIN_PERMISO = '42501';
const TABLAS = ['ordenes_plan', 'orden_plan_sedes', 'pagos_plan'] as const;
const ROLES = ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'] as const;
let venta: Venta;
let ana: string;
let deAna: { ordenId: string; referencia: string };
let deBeto: { ordenId: string; referencia: string };

usarIpsDesde(225);
beforeAll(async () => {
  await quitarOperadores();
  venta = await publicarVenta();
  ana = await duenaNueva();
  deAna = await ordenConPago(ana, venta);
  const beto = await duenaNueva();
  deBeto = await ordenConPago(beto, venta);
  [hotelA, hotelB] = [hotelDe(ana), hotelDe(beto)];
});
afterAll(async () => {
  await quitarOperadores();
});
const enA = (...sql: string[]) => comoRol('gesthor_app', hotelA.empresaId, ...sql);
const referencia = () => `gta-${randomBytes(16).toString('hex')}`;
const insertarSede = (empresaId: string, ordenId: string, numero: number) =>
  `INSERT INTO orden_plan_sedes VALUES ('${empresaId}', '${ordenId}', ${numero}, 5000, '{motor-reservas}')`;
const insertarPago = (empresaId: string, ordenId: string) =>
  `INSERT INTO pagos_plan (empresa_id, referencia, orden_id, modo, creado_en, vence_en)
   VALUES ('${empresaId}', '${referencia()}', '${ordenId}', 'prueba', now(), now() + interval '30 minutes')`;

describe('entre empresas', () => {
  it('no se ve ni se toca lo de otra, y sin contexto no hay nada', async () => {
    for (const tabla of TABLAS) {
      const filas = await enA(`SELECT DISTINCT empresa_id::text AS e FROM ${tabla}`);
      expect(filas, tabla).toEqual([{ e: hotelA.empresaId }]);
      const sin = await comoRol('gesthor_app', '', `SELECT 1 FROM ${tabla}`);
      expect(sin === '22P02' || (Array.isArray(sin) && sin.length === 0), tabla).toBe(true);
    }
    for (const sql of [
      `UPDATE pagos_plan SET estado = 'aprobado', transaccion_id = 'x' WHERE referencia = '${deBeto.referencia}'`,
      `UPDATE ordenes_plan SET estado = 'pagada' WHERE id = '${deBeto.ordenId}'`,
    ])
      expect(await enA(sql), sql).toEqual([]);
  });

  it('no se inserta en nombre de otra, ni se cuelga un pago o una sede de su orden', async () => {
    for (const sql of [
      insertarSede(hotelB.empresaId, deBeto.ordenId, 2),
      insertarPago(hotelB.empresaId, deBeto.ordenId),
      `INSERT INTO ordenes_plan (empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva)
       VALUES ('${hotelB.empresaId}', '${randomUUID()}', ${venta.oferta}, '${venta.planId}', '2026-12-23', 1, 0)`,
    ])
      expect(await enA(sql), sql).toBe(SIN_PERMISO);
    expect(await enA(insertarSede(hotelA.empresaId, deBeto.ordenId, 1))).toBe(SIN_PERMISO);
    expect(await enA(insertarPago(hotelA.empresaId, deBeto.ordenId))).toBe('23503');
  });
});

describe('dar por pagado lo que no se pagó', () => {
  it('gesthor_app no cambia montos, dueños, referencias ni fechas, no borra y no quita los disparadores', async () => {
    for (const sql of [
      'UPDATE ordenes_plan SET subtotal = 1',
      `UPDATE ordenes_plan SET empresa_id = '${hotelB.empresaId}'`,
      `UPDATE pagos_plan SET orden_id = '${randomUUID()}'`,
      `UPDATE pagos_plan SET vence_en = now() + interval '1 year'`,
      `UPDATE pagos_plan SET referencia = '${referencia()}'`,
      'UPDATE orden_plan_sedes SET habitaciones = 1',
      ...TABLAS.flatMap((t) => [
        `DELETE FROM ${t}`,
        `TRUNCATE ${t} CASCADE`,
        `ALTER TABLE ${t} DISABLE TRIGGER ALL`,
        `ALTER TABLE ${t} NO FORCE ROW LEVEL SECURITY`,
        `DROP TRIGGER cobro_inmutable ON ${t}`,
      ]),
      'SET LOCAL session_replication_role = replica',
      'DROP FUNCTION plataforma.cobro_inmutable() CASCADE',
    ])
      expect(await enA(sql), sql).toBe(SIN_PERMISO);
    // El total es una columna calculada: PostgreSQL la rechaza antes de mirar los permisos.
    expect(await enA('UPDATE ordenes_plan SET total = 1')).toBe('428C9');
  });

  it('ni salta estados: pagada sin pago aprobado, anulada sin pagarse o un pago que retrocede', async () => {
    const donde = `WHERE id = '${deAna.ordenId}'`;
    const pago = (cambio: string) =>
      `UPDATE pagos_plan SET ${cambio} WHERE referencia = '${deAna.referencia}'`;
    for (const sentencias of [
      [`UPDATE ordenes_plan SET estado = 'pagada' ${donde}`],
      [`UPDATE ordenes_plan SET estado = 'anulada' ${donde}`],
      [
        pago(`estado = 'rechazado', transaccion_id = 'x'`),
        `UPDATE ordenes_plan SET estado = 'pagada' ${donde}`,
      ],
      [
        pago(`estado = 'aprobado', transaccion_id = 'x'`),
        pago(`estado = 'creado', transaccion_id = NULL`),
      ],
      [
        pago(`estado = 'aprobado', transaccion_id = 'x'`),
        pago(`estado = 'anulado', transaccion_id = 'y'`),
      ],
    ])
      expect(await enA(...sentencias), sentencias.join('; ')).toBe(SIN_PERMISO);
    expect(await enA(pago(`estado = 'aprobado'`))).toBe('23514');
    expect(await enA(pago(`estado = 'pendiente', transaccion_id = '../x'`))).toBe('23514');
  });

  it('los demás roles no escriben ni leen las órdenes', async () => {
    for (const rol of ROLES.slice(1))
      for (const tabla of TABLAS)
        for (const sql of [
          `INSERT INTO ${tabla} (empresa_id) VALUES ('${hotelA.empresaId}')`,
          `UPDATE ${tabla} SET empresa_id = empresa_id`,
          `DELETE FROM ${tabla}`,
        ])
          expect(await comoRol(rol, hotelA.empresaId, sql), `${rol}: ${sql}`).toBe(SIN_PERMISO);
  });

  it('ni el dueño de las tablas las vacía, tampoco como réplica', async () => {
    const antes = await fotoOrden(deAna.ordenId);
    for (const sql of [
      'TRUNCATE pagos_plan CASCADE',
      `DELETE FROM pagos_plan WHERE referencia = '${deAna.referencia}'`,
      `UPDATE ordenes_plan SET subtotal = 1 WHERE id = '${deAna.ordenId}'`,
    ])
      await expect(
        consultar(`DO $x$ BEGIN SET LOCAL session_replication_role = replica; ${sql}; END $x$`, []),
        sql,
      ).rejects.toMatchObject({ code: SIN_PERMISO });
    expect(await fotoOrden(deAna.ordenId)).toEqual(antes);
  });
});

describe('lo contratado', () => {
  // 0033: «Nada de eso cambia después». Con una sede más, #82 activaría lo que nadie pagó.
  it('a una orden ya pagada no se le agrega una sede', async () => {
    const eva = await duenaNueva();
    const { empresaId } = hotelDe(eva);
    const { ordenId, referencia: ref } = await ordenConPago(eva, venta);
    const r = await confirmar(eva, ordenId, transaccion('APPROVED', ref));
    expect(r.json?.estado).toBe('pagada');
    const agregar = insertarSede(empresaId, ordenId, 2);
    expect(await comoRol('gesthor_app', empresaId, agregar)).toBe(SIN_PERMISO);
  });
});
