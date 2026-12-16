import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';
import { sembrarEmpresas, sembrarMiembro } from './semillas';

/**
 * Aislamiento de public.roles_sede (#61, ADR-0013). Su política filtra solo por empresa: es la tabla de la que
 * sale app.sedes. Por eso aquí se prueba que otra empresa no lee, asigna, cambia ni quita roles, y que una
 * empresa no asigna roles a miembros ni sedes ajenos.
 */
const app = conectarComoApp();
const enA = contexto(IDS.empresaA, IDS.sedeA1);
const enB = contexto(IDS.empresaB, IDS.sedeB1);
let miembroA = '';
let miembroB = '';

beforeAll(async () => {
  await sembrarEmpresas();
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(
      `INSERT INTO public.sedes (empresa_id, id, nombre, ciudad)
       VALUES ($1, $2, 'Sede A1', 'Cali'), ($3, $4, 'Sede B1', 'Pasto') ON CONFLICT DO NOTHING`,
      [IDS.empresaA, IDS.sedeA1, IDS.empresaB, IDS.sedeB1],
    );
    const idDe = async (cuenta: string) =>
      (
        await admin.pool.query<{ id: string }>('SELECT id FROM miembros WHERE cuenta_id = $1', [
          cuenta,
        ])
      ).rows[0]!.id;
    miembroA = await idDe(await sembrarMiembro(IDS.empresaA));
    miembroB = await idDe(await sembrarMiembro(IDS.empresaB));
  } finally {
    await admin.pool.end();
  }
  await asignar(enA, IDS.empresaA, miembroA, IDS.sedeA1);
});
afterAll(() => app.pool.end());

function asignar(ctx: typeof enA, empresa: string, miembro: string, sede: string) {
  return ejecutarEnEmpresa(app, ctx, (tx) =>
    tx.execute(sql`INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol)
                   VALUES (${empresa}, ${miembro}, ${sede}, 'recepcion')`),
  );
}

const visibles = (ctx: typeof enA) =>
  ejecutarEnEmpresa(app, ctx, async (tx) => {
    const { rows } = await tx.execute<{ miembro_id: string }>(
      sql`SELECT miembro_id FROM roles_sede`,
    );
    return rows.map((r) => r.miembro_id);
  });

describe('aislamiento de roles por sede', () => {
  it('cada empresa ve solo sus roles', async () => {
    expect(await visibles(enA)).toContain(miembroA);
    expect(await visibles(enB)).not.toContain(miembroA);
  });

  it('otra empresa no cambia ni quita roles ajenos', async () => {
    const tocadas = await ejecutarEnEmpresa(app, enB, async (tx) => {
      const cambio = await tx.execute(sql`UPDATE roles_sede SET rol = 'administrador'`);
      const borrado = await tx.execute(sql`DELETE FROM roles_sede`);
      return (cambio.rowCount ?? 0) + (borrado.rowCount ?? 0);
    });
    expect(tocadas).toBe(0);
    expect(await visibles(enA)).toContain(miembroA);
  });

  it('nadie asigna roles en otra empresa, ni a un miembro o una sede ajenos', async () => {
    await expect(asignar(enB, IDS.empresaA, miembroA, IDS.sedeA1)).rejects.toMatchObject({
      cause: { code: '42501' },
    });
    await expect(asignar(enB, IDS.empresaB, miembroA, IDS.sedeB1)).rejects.toMatchObject({
      cause: { code: '23503' },
    });
    await expect(asignar(enA, IDS.empresaA, miembroA, IDS.sedeB1)).rejects.toMatchObject({
      cause: { code: '23503' },
    });
    expect(miembroB).not.toBe(miembroA);
  });

  it('sin contexto no se ve nada', async () => {
    const { rows } = await app.pool.query('SELECT 1 FROM roles_sede');
    expect(rows).toEqual([]);
  });
});
