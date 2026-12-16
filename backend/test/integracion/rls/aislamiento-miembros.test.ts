import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';
import { sembrarEmpresas, sembrarMiembro } from './semillas';

/**
 * Aislamiento de public.miembros (ADR-0005 §6) y la regla del registro: por INSERT solo entra el dueño
 * fundador con su cuenta recién creada (registrar_pertenencia), así ninguna empresa se cuelga de una
 * cuenta ajena. Las invitaciones (#61) tendrán su propia función.
 */
const app = conectarComoApp();
const enA = contexto(IDS.empresaA, IDS.sedeA1);
const enB = contexto(IDS.empresaB, IDS.sedeB1);
let cuentaDeA = '';
let cuentaDeB = '';

beforeAll(async () => {
  await sembrarEmpresas();
  cuentaDeA = await sembrarMiembro(IDS.empresaA);
  cuentaDeB = await sembrarMiembro(IDS.empresaB);
});
afterAll(() => app.pool.end());

const cuentasVisibles = (ctx: typeof enA) =>
  ejecutarEnEmpresa(app, ctx, async (tx) => {
    const { rows } = await tx.execute<{ cuenta_id: string }>(sql`SELECT cuenta_id FROM miembros`);
    return rows.map((r) => r.cuenta_id);
  });

const agregarMiembro = (ctx: typeof enA, empresaId: string, cuentaId: string, esDueno = true) =>
  ejecutarEnEmpresa(app, ctx, (tx) =>
    tx.execute(sql`INSERT INTO miembros (empresa_id, cuenta_id, es_dueno)
                   VALUES (${empresaId}, ${cuentaId}, ${esDueno})`),
  );

describe('aislamiento de miembros', () => {
  it('cada empresa ve solo sus miembros', async () => {
    const enLaA = await cuentasVisibles(enA);
    expect(enLaA).toContain(cuentaDeA);
    expect(enLaA).not.toContain(cuentaDeB);
    expect(await cuentasVisibles(enB)).not.toContain(cuentaDeA);
  });

  it('otra empresa no cambia el estado de un miembro ajeno y nadie borra miembros', async () => {
    const cambiadas = await ejecutarEnEmpresa(
      app,
      enB,
      async (tx) =>
        (
          await tx.execute(
            sql`UPDATE miembros SET estado = 'inactivo' WHERE cuenta_id = ${cuentaDeA}`,
          )
        ).rowCount,
    );
    expect(cambiadas).toBe(0);
    const borrar = ejecutarEnEmpresa(app, enA, (tx) => tx.execute(sql`DELETE FROM miembros`));
    await expect(borrar).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('la cuenta de un miembro no se cambia nunca desde la API', async () => {
    const editar = ejecutarEnEmpresa(app, enA, (tx) =>
      tx.execute(sql`UPDATE miembros SET cuenta_id = ${cuentaDeB}`),
    );
    await expect(editar).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('el rol de dueño se edita, pero la empresa nunca se queda sin un dueño activo (#61)', async () => {
    const sinDuenos = ejecutarEnEmpresa(app, enA, (tx) =>
      tx.execute(sql`UPDATE miembros SET es_dueno = false`),
    );
    await expect(sinDuenos).rejects.toMatchObject({ cause: { code: 'GT002' } });
    const cuentaDueno = await sembrarMiembro(IDS.empresaA, { esDueno: true });
    const quitado = await ejecutarEnEmpresa(app, enA, async (tx) => {
      const r = await tx.execute(
        sql`UPDATE miembros SET es_dueno = false WHERE cuenta_id = ${cuentaDeA}`,
      );
      return r.rowCount;
    });
    expect(quitado).toBe(1);
    expect(cuentaDueno).not.toBe(cuentaDeA);
  });

  it('nadie agrega miembros en otra empresa', async () => {
    await expect(agregarMiembro(enB, IDS.empresaA, cuentaDeB)).rejects.toMatchObject({
      cause: { code: '42501' },
    });
  });

  it('una empresa no puede colgarse de una cuenta ajena, ni como dueño ni como empleado', async () => {
    await expect(agregarMiembro(enA, IDS.empresaA, cuentaDeB)).rejects.toMatchObject({
      cause: { code: '42501' },
    });
    await expect(agregarMiembro(enA, IDS.empresaA, cuentaDeB, false)).rejects.toMatchObject({
      cause: { code: '42501' },
    });
  });

  it('sin contexto no se ve ni se agrega nada', async () => {
    const { rows } = await app.pool.query('SELECT 1 FROM miembros');
    expect(rows).toEqual([]);
    const sinContexto = app.db.execute(
      sql`INSERT INTO miembros (empresa_id, cuenta_id) VALUES (${IDS.empresaA}, ${randomUUID()})`,
    );
    await expect(sinContexto).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});
