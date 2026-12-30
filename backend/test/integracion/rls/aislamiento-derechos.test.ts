import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';
import { sembrarEmpresas, sembrarSedes } from './semillas';

/**
 * Aislamiento de public.movimientos_derecho (#64, ADR-0011). Es solo de inserción: además de no cruzar empresas
 * ni sedes, nadie con gesthor_app edita, borra ni firma por otro.
 */
const app = conectarComoApp();
const admin = conectarBasePrueba();
const enA = contexto(IDS.empresaA, IDS.sedeA1);
const enA2 = contexto(IDS.empresaA, IDS.sedeA2);
const duenoA = contexto(IDS.empresaA, IDS.sedeA1, [IDS.sedeA1, IDS.sedeA2]);
const enB = contexto(IDS.empresaB, IDS.sedeB1);

beforeAll(async () => {
  await sembrarEmpresas();
  await sembrarSedes();
});
afterAll(() => Promise.all([app.pool.end(), admin.pool.end()]));

const pagar = (ctx: typeof enA, empresa: string, sede: string, pago = randomUUID()) =>
  ejecutarEnEmpresa(app, ctx, async (tx) => {
    await tx.execute(sql`
      INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, pago_ref)
      VALUES (${empresa}, ${sede}, 'servicios', 'otorgar', 'suscripcion', now(), ${pago})`);
    return pago;
  });
const ve = (ctx: typeof enA, pago: string) =>
  ejecutarEnEmpresa(app, ctx, async (tx) => {
    const { rows } = await tx.execute(
      sql`SELECT 1 FROM movimientos_derecho WHERE pago_ref = ${pago}`,
    );
    return rows.length;
  });
const falla = (codigo: string) => ({ cause: { code: codigo } });

describe('aislamiento de derechos', () => {
  it('cada empresa y cada sede ve solo lo suyo; el dueño ve sus sedes', async () => {
    const pago = await pagar(enA, IDS.empresaA, IDS.sedeA1);
    expect([await ve(enA, pago), await ve(enA2, pago), await ve(enB, pago)]).toEqual([1, 0, 0]);
    expect(await ve(duenoA, pago)).toBe(1);
    const { rows } = await app.pool.query('SELECT 1 FROM movimientos_derecho');
    expect(rows).toEqual([]);
  });

  it('nadie otorga en otra empresa ni fuera de la sede activa', async () => {
    await expect(pagar(enB, IDS.empresaA, IDS.sedeA1)).rejects.toMatchObject(falla('42501'));
    await expect(pagar(duenoA, IDS.empresaA, IDS.sedeA2)).rejects.toMatchObject(falla('42501'));
    // Una sede de otra empresa puesta en el contexto propio: la llave foránea la rechaza.
    const cruzado = contexto(IDS.empresaA, IDS.sedeB1);
    await expect(pagar(cruzado, IDS.empresaA, IDS.sedeB1)).rejects.toMatchObject(falla('23503'));
  });

  it('la bitácora no se edita ni se borra, y quien actúa lo pone el contexto', async () => {
    const pago = await pagar(enA, IDS.empresaA, IDS.sedeA1);
    const correr = (consulta: ReturnType<typeof sql>) =>
      ejecutarEnEmpresa(app, enA, (tx) => tx.execute(consulta));
    for (const consulta of [
      sql`UPDATE movimientos_derecho SET vence_en = now()`,
      sql`DELETE FROM movimientos_derecho`,
      sql`TRUNCATE movimientos_derecho`,
      sql`INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, pago_ref, actor_id)
          VALUES (${IDS.empresaA}, ${IDS.sedeA1}, 'servicios', 'otorgar', 'suscripcion', now(), 'x', ${randomUUID()})`,
    ]) {
      await expect(correr(consulta)).rejects.toMatchObject(falla('42501'));
    }
    const { rows } = await admin.pool.query<{ actor_id: string }>(
      'SELECT actor_id FROM movimientos_derecho WHERE pago_ref = $1',
      [pago],
    );
    expect(rows).toEqual([{ actor_id: enA.usuarioId }]);
  });

  it('ni gesthor_worker ni gesthor_lectura ni gesthor_sesion tienen permisos sobre la bitácora', async () => {
    const { rows } = await admin.pool.query(`
      SELECT rolname FROM pg_roles WHERE rolname IN ('gesthor_worker', 'gesthor_lectura', 'gesthor_sesion')
         AND has_any_column_privilege(oid, 'public.movimientos_derecho', 'SELECT, INSERT, UPDATE')`);
    expect(rows).toEqual([]);
  });

  it('la base no deja otorgar dos veces con el mismo pago en una sede; en otra sede sí', async () => {
    const pago = await pagar(enA, IDS.empresaA, IDS.sedeA1);
    await expect(pagar(enA, IDS.empresaA, IDS.sedeA1, pago)).rejects.toMatchObject(falla('23505'));
    await expect(pagar(enA2, IDS.empresaA, IDS.sedeA2, pago)).resolves.toBe(pago);
  });

  it('la base rechaza movimientos imposibles', async () => {
    const insertar = (valores: string) =>
      admin.pool.query(`INSERT INTO movimientos_derecho
        (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, pago_ref, actor_id)
        VALUES ('${IDS.empresaA}', '${IDS.sedeA1}', ${valores}, '${enA.usuarioId}')`);
    for (const valores of [
      `'servicios', 'otorgar', 'suscripcion', now(), NULL, NULL, NULL`, // sin pago
      `'servicios', 'otorgar', 'regalo', now(), now() + interval '1 day', 'x', 'pago'`, // regalo con pago
      `'servicios', 'otorgar', 'prueba', now(), NULL, 'x', NULL`, // prueba sin vencimiento
      `'servicios', 'otorgar', 'regalo', now(), now() + interval '1 day', NULL, NULL`, // sin motivo
      `'servicios', 'otorgar', 'regalo', now(), now() - interval '1 day', 'x', NULL`, // vence antes
      `'servicios', 'revocar', 'regalo', now(), now() + interval '1 day', 'x', NULL`, // corte que vence
      `'servicios', 'revocar', 'suscripcion', now(), NULL, 'x', NULL`, // cortar a mano lo pagado
      `'Servicios!', 'revocar', 'regalo', now(), NULL, 'x', NULL`, // código mal escrito
    ]) {
      await expect(insertar(valores), valores).rejects.toMatchObject({ code: '23514' });
    }
  });
});
