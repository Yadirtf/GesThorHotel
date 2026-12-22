import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { registrarEventos } from '../../../src/compartido/infraestructura/eventos/registrar-eventos';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';
import { sembrarEmpresas, sembrarSedes } from './semillas';

/** Aislamiento de public.auditoria (#67, ADR-0016): cada empresa ve lo suyo y nadie, ni el dueño de la base, lo toca. */
const app = conectarComoApp();
const admin = conectarBasePrueba();
const enA = contexto(IDS.empresaA, IDS.sedeA1);
const enA2 = contexto(IDS.empresaA, IDS.sedeA2);
const enB = contexto(IDS.empresaB, IDS.sedeB1);
const falla = (codigo: string) => ({ cause: { code: codigo } });

beforeAll(async () => {
  await sembrarEmpresas();
  await sembrarSedes();
  await ejecutarEnEmpresa(app, enA, (tx) =>
    registrarEventos(tx, [{ tipo: 'empresas.sede-creada', ocurridoEn: new Date(), carga: {} }]),
  );
});
afterAll(() => Promise.all([app.pool.end(), admin.pool.end()]));

const visibles = (ctx: typeof enA, empresa: string) =>
  ejecutarEnEmpresa(app, ctx, async (tx) => {
    const { rows } = await tx.execute(sql`SELECT 1 FROM auditoria WHERE empresa_id = ${empresa}`);
    return rows.length;
  });

describe('aislamiento de la auditoría', () => {
  it('una empresa no ve la de otra, y sin contexto no se ve nada', async () => {
    expect(await visibles(enA, IDS.empresaA)).toBeGreaterThan(0);
    // Desde otra sede de la misma empresa se ve igual: el registro es de toda la empresa.
    expect(await visibles(enA2, IDS.empresaA)).toBe(await visibles(enA, IDS.empresaA));
    expect(await visibles(enB, IDS.empresaA)).toBe(0);
    expect((await app.pool.query('SELECT 1 FROM auditoria')).rows).toEqual([]);
  });

  it('gesthor_app no escribe, cambia, borra ni vacía el registro', async () => {
    for (const consulta of [
      sql`INSERT INTO auditoria (empresa_id, id, usuario_id, tipo, version, carga, ocurrido_en)
          VALUES (${IDS.empresaA}, gen_random_uuid(), gen_random_uuid(), 'a.b', 1, '{}', now())`,
      sql`UPDATE auditoria SET tipo = 'a.b'`,
      sql`DELETE FROM auditoria`,
      sql`TRUNCATE auditoria`,
    ]) {
      await expect(ejecutarEnEmpresa(app, enA, (tx) => tx.execute(consulta))).rejects.toMatchObject(
        falla('42501'),
      );
    }
  });

  it('ni el dueño de la base la cambia, borra ni vacía', async () => {
    for (const consulta of [
      "UPDATE auditoria SET tipo = 'a.b'",
      'DELETE FROM auditoria',
      'TRUNCATE auditoria',
    ]) {
      await expect(admin.pool.query(consulta)).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('nadie más tiene permisos: gesthor_auditoria solo inserta', async () => {
    const { rows } = await admin.pool.query<{ permiso: string }>(`
      SELECT r.rolname || ' ' || a.privilege_type AS permiso
        FROM pg_class c, aclexplode(c.relacl) a JOIN pg_roles r ON r.oid = a.grantee
       WHERE c.oid = 'public.auditoria'::regclass AND r.oid <> c.relowner ORDER BY 1`);
    expect(rows.map((r) => r.permiso)).toEqual(['gesthor_app SELECT', 'gesthor_auditoria INSERT']);
  });
});
