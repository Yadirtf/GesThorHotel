import { randomInt, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';
import { NITS, sembrarEmpresas } from './semillas';

/**
 * Aislamiento de public.empresas (ADR-0005 §6). Tiene una fila por empresa, así que la plantilla de
 * probar-aislamiento.ts no le sirve: aquí están los mismos casos más la unicidad global del NIT.
 */
const app = conectarComoApp();
beforeAll(sembrarEmpresas);
afterAll(() => app.pool.end());

const enA = contexto(IDS.empresaA, IDS.sedeA1);
const enB = contexto(IDS.empresaB, IDS.sedeB1);
const nitNuevo = () => String(randomInt(100_000_000, 999_999_999));

const verEmpresas = (ctx: typeof enA) =>
  ejecutarEnEmpresa(app, ctx, async (tx) => {
    const { rows } = await tx.execute<{ empresa_id: string }>(
      sql`SELECT empresa_id FROM empresas ORDER BY empresa_id`,
    );
    return rows.map((r) => r.empresa_id);
  });

const crearEmpresa = (empresaId: string, nit: string, ctx = contexto(empresaId, randomUUID())) =>
  ejecutarEnEmpresa(app, ctx, (tx) =>
    tx.execute(sql`INSERT INTO empresas (empresa_id, id, nit, digito_verificacion, razon_social)
                   VALUES (${empresaId}, ${empresaId}, ${nit}, 0, 'Hotel nuevo')`),
  );

describe('aislamiento de empresas', () => {
  it('cada empresa ve solo su fila', async () => {
    expect(await verEmpresas(enA)).toEqual([IDS.empresaA]);
    expect(await verEmpresas(enB)).toEqual([IDS.empresaB]);
  });

  it('otra empresa no puede cambiar ni borrar la fila ajena', async () => {
    const cambiadas = await ejecutarEnEmpresa(
      app,
      enB,
      async (tx) =>
        (
          await tx.execute(
            sql`UPDATE empresas SET razon_social = 'X' WHERE empresa_id = ${IDS.empresaA}`,
          )
        ).rowCount,
    );
    expect(cambiadas).toBe(0);
    const borrar = ejecutarEnEmpresa(app, enA, (tx) =>
      tx.execute(sql`DELETE FROM empresas WHERE empresa_id = ${IDS.empresaA}`),
    );
    await expect(borrar).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('el NIT no se puede editar desde la API', async () => {
    const editar = ejecutarEnEmpresa(app, enA, (tx) =>
      tx.execute(sql`UPDATE empresas SET nit = ${nitNuevo()}`),
    );
    await expect(editar).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('nadie crea una empresa a nombre de otra', async () => {
    await expect(crearEmpresa(randomUUID(), nitNuevo(), enB)).rejects.toMatchObject({
      cause: { code: '42501' },
    });
  });

  it('sin contexto no se ve ni se crea nada', async () => {
    const { rows } = await app.pool.query('SELECT 1 FROM empresas');
    expect(rows).toEqual([]);
    const sinContexto = app.db.execute(
      sql`INSERT INTO empresas (empresa_id, nit, digito_verificacion, razon_social)
          VALUES (${randomUUID()}, ${nitNuevo()}, 0, 'Hotel')`,
    );
    await expect(sinContexto).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('en solo lectura la base rechaza escribir', async () => {
    const lectura = contexto(IDS.empresaA, IDS.sedeA1, [IDS.sedeA1], true);
    const intento = ejecutarEnEmpresa(app, lectura, (tx) =>
      tx.execute(sql`UPDATE empresas SET razon_social = 'Y'`),
    );
    await expect(intento).rejects.toMatchObject({ cause: { code: '25006' } });
  });

  it('el NIT es único entre todas las empresas aunque RLS no deje ver la otra', async () => {
    await expect(crearEmpresa(randomUUID(), NITS.empresaA)).rejects.toMatchObject({
      cause: { code: '23505', constraint: 'nits_registrados_unico' },
    });
    await expect(crearEmpresa(randomUUID(), nitNuevo())).resolves.toBeDefined();
  });

  it('el id de la fila es el de la empresa', async () => {
    const empresaId = randomUUID();
    const otroId = ejecutarEnEmpresa(app, contexto(empresaId, randomUUID()), (tx) =>
      tx.execute(sql`INSERT INTO empresas (empresa_id, id, nit, digito_verificacion, razon_social)
                     VALUES (${empresaId}, ${randomUUID()}, ${nitNuevo()}, 0, 'Hotel')`),
    );
    await expect(otroId).rejects.toMatchObject({
      cause: { code: '23514', constraint: 'empresas_id_es_empresa' },
    });
  });

  it('una empresa tiene una sola fila', async () => {
    await expect(crearEmpresa(IDS.empresaA, nitNuevo(), enA)).rejects.toMatchObject({
      cause: { code: '23505' },
    });
  });
});
