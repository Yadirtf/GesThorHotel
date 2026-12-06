import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';

/**
 * ADR-0005, sección 6: recorre el catálogo y falla si una tabla de negocio nueva olvidó su aislamiento.
 * Corre después de todas las migraciones, así que cubre cada tabla que llegue.
 */
const admin = conectarBasePrueba();
afterAll(() => admin.pool.end());

const ESQUEMAS_FUERA = `('pg_catalog', 'information_schema', 'pg_toast', 'drizzle', 'plataforma')`;
const DE_NEGOCIO = `n.nspname NOT IN ${ESQUEMAS_FUERA} AND n.nspname NOT LIKE 'pg_temp%' AND n.nspname NOT LIKE 'pg_toast_temp%'`;

describe('catálogo de la base', () => {
  it('cada tabla de negocio tiene empresa_id, RLS forzada y una sola política permisiva', async () => {
    const { rows } = await admin.pool.query<{ tabla: string }>(`
      SELECT n.nspname || '.' || c.relname AS tabla
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('r', 'p') AND ${DE_NEGOCIO}
         AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity
           OR NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'empresa_id'
                            AND a.attnotnull AND a.atttypid = 'uuid'::regtype AND NOT a.attisdropped)
           OR (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid AND p.polpermissive) <> 1)`);
    expect(rows.map((r) => r.tabla)).toEqual([]);
  });

  it('las vistas de negocio usan security_invoker', async () => {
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
