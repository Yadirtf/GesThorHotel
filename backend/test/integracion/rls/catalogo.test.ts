import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';
import { TABLAS_AISLADAS } from './tablas-aisladas';

/**
 * ADR-0005, sección 6: recorre el catálogo y falla si una tabla de negocio nueva olvidó su aislamiento.
 * Corre después de todas las migraciones, así que cubre cada tabla que llegue.
 */
const admin = conectarBasePrueba();
afterAll(() => admin.pool.end());

const ESQUEMAS_FUERA = `('pg_catalog', 'information_schema', 'pg_toast', 'drizzle', 'plataforma')`;
/**
 * Tablas con sede_id cuya política filtra solo por empresa (ADR-0013): roles_sede es el dato que produce
 * app.sedes, así que no puede filtrarse por él. El alcance por sede lo decide el dominio.
 */
const SIN_FILTRO_DE_SEDE = `('roles_sede')`;
const DE_NEGOCIO = `n.nspname NOT IN ${ESQUEMAS_FUERA} AND n.nspname NOT LIKE 'pg_temp%' AND n.nspname NOT LIKE 'pg_toast_temp%'`;

describe('catálogo de la base', () => {
  it('cada tabla de negocio tiene empresa_id, RLS forzada y una sola política permisiva', async () => {
    const { rows } = await admin.pool.query<{ tabla: string }>(`
      SELECT n.nspname || '.' || c.relname AS tabla
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('r', 'p', 'f') AND ${DE_NEGOCIO}
         AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity
           OR NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'empresa_id'
                            AND a.attnotnull AND a.atttypid = 'uuid'::regtype AND NOT a.attisdropped)
           OR (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid AND p.polpermissive) <> 1)`);
    expect(rows.map((r) => r.tabla)).toEqual([]);
  });

  it('la política aísla de verdad: FOR ALL, sin PUBLIC y usando el contexto de empresa y sede', async () => {
    const { rows } = await admin.pool.query<{ tabla: string }>(`
      SELECT c.relname AS tabla
        FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE ${DE_NEGOCIO} AND (
             p.polcmd <> '*' OR 0 = ANY (p.polroles)
          OR coalesce(pg_get_expr(p.polqual, p.polrelid), '') NOT LIKE '%empresa_id = app_empresa_id()%'
          OR coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') NOT LIKE '%empresa_id = app_empresa_id()%'
          OR (c.relname NOT IN ${SIN_FILTRO_DE_SEDE}
              AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'sede_id' AND NOT a.attisdropped)
              AND (coalesce(pg_get_expr(p.polqual, p.polrelid), '') NOT LIKE '%sede_id = ANY (app_sedes())%'
                OR coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') NOT LIKE '%sede_id = app_sede_id()%')))`);
    expect(rows.map((r) => r.tabla)).toEqual([]);
  });

  it('cada tabla de negocio está registrada en TABLAS_AISLADAS y tiene su prueba de aislamiento', async () => {
    const { rows } = await admin.pool.query<{ tabla: string }>(`
      SELECT c.relname AS tabla FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('r', 'p', 'f') AND ${DE_NEGOCIO}`);
    const registradas = new Set(TABLAS_AISLADAS.map((t) => t.tabla));
    expect(rows.map((r) => r.tabla).filter((t) => !registradas.has(t))).toEqual([]);
  });

  it('las vistas usan security_invoker (las materializadas no aplican RLS: prohibidas)', async () => {
    const { rows } = await admin.pool.query<{ vista: string }>(`
      SELECT n.nspname || '.' || c.relname AS vista
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('v', 'm') AND ${DE_NEGOCIO}
         AND NOT coalesce(c.reloptions @> ARRAY['security_invoker=true'], false)`);
    expect(rows.map((r) => r.vista)).toEqual([]);
  });

  it('no hay funciones SECURITY DEFINER propias', async () => {
    const { rows } = await admin.pool.query<{ funcion: string }>(`
      SELECT n.nspname || '.' || p.proname AS funcion
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        LEFT JOIN pg_depend d ON d.objid = p.oid AND d.deptype = 'e'
       WHERE p.prosecdef AND d.objid IS NULL AND ${DE_NEGOCIO}`);
    expect(rows.map((r) => r.funcion)).toEqual([]);
  });

  it('todo índice único de negocio empieza por empresa_id', async () => {
    const { rows } = await admin.pool.query<{ indice: string }>(`
      SELECT n.nspname || '.' || ci.relname AS indice
        FROM pg_index i
        JOIN pg_class ci ON ci.oid = i.indexrelid
        JOIN pg_class ct ON ct.oid = i.indrelid
        JOIN pg_namespace n ON n.oid = ct.relnamespace
       WHERE i.indisunique AND ct.relkind IN ('r', 'p') AND ${DE_NEGOCIO}
         AND (SELECT a.attname FROM pg_attribute a WHERE a.attrelid = ct.oid AND a.attnum = i.indkey[0])
             IS DISTINCT FROM 'empresa_id'`);
    expect(rows.map((r) => r.indice)).toEqual([]);
  });
});
