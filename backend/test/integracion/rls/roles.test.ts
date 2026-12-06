import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp } from './conexion-como-app';

/** ADR-0005, sección 6: los roles de la aplicación no pueden saltarse RLS ni crear objetos. */
const admin = conectarBasePrueba();
const app = conectarComoApp();
afterAll(() => Promise.all([admin.pool.end(), app.pool.end()]));

const ROLES = ['gesthor_app', 'gesthor_worker', 'gesthor_lectura'];

describe('roles de la aplicación', () => {
  it('existen sin superusuario, sin BYPASSRLS y sin crear roles ni bases', async () => {
    const { rows } = await admin.pool.query<{ rolname: string; peligroso: boolean }>(
      `SELECT rolname, (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb) AS peligroso
         FROM pg_roles WHERE rolname = ANY($1) ORDER BY rolname`,
      [ROLES],
    );
    expect(rows).toEqual([...ROLES].sort().map((rolname) => ({ rolname, peligroso: false })));
  });

  it('no heredan ningún rol (en Neon, neon_superuser tiene BYPASSRLS)', async () => {
    const { rows } = await admin.pool.query(
      `SELECT r.rolname, g.rolname AS grupo FROM pg_auth_members m
         JOIN pg_roles r ON r.oid = m.member JOIN pg_roles g ON g.oid = m.roleid
        WHERE r.rolname = ANY($1)`,
      [ROLES],
    );
    expect(rows).toEqual([]);
  });

  it('no son dueños de tablas, vistas, secuencias, funciones ni esquemas', async () => {
    const { rows } = await admin.pool.query(
      `SELECT c.relname AS objeto FROM pg_class c JOIN pg_roles r ON r.oid = c.relowner WHERE r.rolname = ANY($1)
       UNION ALL
       SELECT p.proname FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner WHERE r.rolname = ANY($1)
       UNION ALL
       SELECT n.nspname FROM pg_namespace n JOIN pg_roles r ON r.oid = n.nspowner WHERE r.rolname = ANY($1)`,
      [ROLES],
    );
    expect(rows).toEqual([]);
  });

  it('no tienen CREATE en ningún esquema ni en la base', async () => {
    const { rows } = await admin.pool.query(
      `SELECT r.rolname, n.nspname FROM pg_roles r CROSS JOIN pg_namespace n
        WHERE r.rolname = ANY($1) AND has_schema_privilege(r.oid, n.oid, 'CREATE')
       UNION ALL
       SELECT r.rolname, 'base' FROM pg_roles r
        WHERE r.rolname = ANY($1) AND has_database_privilege(r.oid, current_database(), 'CREATE')`,
      [ROLES],
    );
    expect(rows).toEqual([]);
  });

  it('no tienen permisos en el esquema plataforma (cada uno se agrega aquí con su migración)', async () => {
    const { rows } = await admin.pool.query(
      `SELECT grantee, table_name, privilege_type FROM information_schema.role_table_grants
        WHERE table_schema = 'plataforma' AND grantee = ANY($1) ORDER BY 1, 2, 3`,
      [ROLES],
    );
    expect(rows).toEqual([]);
  });

  it('la conexión de prueba realmente actúa como gesthor_app', async () => {
    const { rows } = await app.pool.query<{ usuario: string }>('SELECT current_user AS usuario');
    expect(rows[0]?.usuario).toBe('gesthor_app');
  });

  it('gesthor_app no puede crear tablas', async () => {
    await expect(app.pool.query('CREATE TABLE public.intrusa (id int)')).rejects.toMatchObject({
      code: '42501',
    });
  });
});
