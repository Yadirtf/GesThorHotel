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
 * app.sedes, así que no puede filtrarse por él. El alcance por sede lo decide el dominio. auditoria (ADR-0016): la
 * consulta solo el dueño, que ve también las sedes desactivadas, y sus hechos de cuenta no son de ninguna. orden_plan_sedes (ADR-0021): una orden
 * es de la empresa entera y se lee completa; solo entra quien tiene suscripcion.ver o suscripcion.pagar.
 */
const SIN_FILTRO_DE_SEDE = `('roles_sede', 'auditoria', 'orden_plan_sedes')`;
const DE_SEDE = `(c.relname NOT IN ${SIN_FILTRO_DE_SEDE} AND EXISTS (SELECT 1 FROM pg_attribute a
  WHERE a.attrelid = c.oid AND a.attname = 'sede_id' AND NOT a.attisdropped))`;
const DE_NEGOCIO = `n.nspname NOT IN ${ESQUEMAS_FUERA} AND n.nspname NOT LIKE 'pg_temp%' AND n.nspname NOT LIKE 'pg_toast_temp%'`;

/**
 * Tablas de sede que un rol puede cambiar o borrar (también por columna) sin una política RESTRICTIVE de ese
 * comando y para ese rol que lo limite a la sede activa (#187): WITH CHECK no cubre DELETE, ni mira de qué sede
 * era la fila que cambia un UPDATE.
 */
const EDITABLES_SIN_LIMITE = `
  SELECT c.relname || ' ' || r.rolname || ' ' || o.comando AS falta
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN pg_roles r
    CROSS JOIN (VALUES ('UPDATE', 'w'), ('DELETE', 'd')) AS o (comando, letra)
   WHERE c.relkind IN ('r', 'p') AND ${DE_NEGOCIO} AND c.relname NOT IN ${SIN_FILTRO_DE_SEDE}
     AND r.rolname IN ('gesthor_app', 'gesthor_worker', 'gesthor_lectura')
     AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'sede_id' AND NOT a.attisdropped)
     AND CASE o.comando WHEN 'UPDATE' THEN has_any_column_privilege(r.oid, c.oid, 'UPDATE')
                        ELSE has_table_privilege(r.oid, c.oid, 'DELETE') END
     AND NOT EXISTS (SELECT 1 FROM pg_policy p
                      WHERE p.polrelid = c.oid AND NOT p.polpermissive AND p.polcmd::text = o.letra
                        AND r.oid = ANY (p.polroles)
                        AND pg_get_expr(p.polqual, p.polrelid) = '(sede_id = app_sede_id())')
   ORDER BY 1`;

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
       WHERE ${DE_NEGOCIO} AND p.polpermissive AND (
             p.polcmd <> '*' OR 0 = ANY (p.polroles)
          OR pg_get_expr(p.polqual, p.polrelid) IS DISTINCT FROM CASE WHEN ${DE_SEDE}
               THEN '((empresa_id = app_empresa_id()) AND (sede_id = ANY (app_sedes())))'
               ELSE '(empresa_id = app_empresa_id())' END
          OR pg_get_expr(p.polwithcheck, p.polrelid) IS DISTINCT FROM CASE WHEN ${DE_SEDE}
               THEN '((empresa_id = app_empresa_id()) AND (sede_id = app_sede_id()))'
               ELSE '(empresa_id = app_empresa_id())' END)`);
    expect(rows.map((r) => r.tabla)).toEqual([]);
  });

  it('ningún rol de la app puede vaciar una tabla ni colgarle referencias o disparadores: la RLS no los cubre', async () => {
    const { rows } = await admin.pool.query<{ exceso: string }>(`
      SELECT r.rolname || ' ' || c.relname AS exceso
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN pg_roles r
       WHERE c.relkind IN ('r', 'p') AND ${DE_NEGOCIO}
         AND r.rolname LIKE 'gesthor\\_%' AND NOT r.rolsuper AND r.oid <> c.relowner
         AND has_table_privilege(r.oid, c.oid, 'TRUNCATE, REFERENCES, TRIGGER')`);
    expect(rows.map((r) => r.exceso)).toEqual([]);
  });

  it('una tabla de sede editable solo se cambia y se borra en la sede activa', async () => {
    const { rows } = await admin.pool.query<{ falta: string }>(EDITABLES_SIN_LIMITE);
    expect(rows.map((r) => r.falta)).toEqual([]);
  });

  it('y la regla de verdad detecta una tabla que las olvidó', async () => {
    const cliente = await admin.pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query(`
        CREATE TABLE public.prueba_olvidada (empresa_id uuid, sede_id uuid, nombre text);
        GRANT UPDATE (nombre), DELETE ON public.prueba_olvidada TO gesthor_app;`);
      const { rows } = await cliente.query<{ falta: string }>(EDITABLES_SIN_LIMITE);
      expect(rows.map((r) => r.falta)).toEqual([
        'prueba_olvidada gesthor_app DELETE',
        'prueba_olvidada gesthor_app UPDATE',
      ]);
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
    }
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

  it('solo se borra en cascada lo que es atributo del padre (ADR-0005 §4)', async () => {
    const { rows } = await admin.pool.query<{ llave: string }>(`
      SELECT co.conname AS llave
        FROM pg_constraint co JOIN pg_namespace n ON n.oid = co.connamespace
       WHERE co.contype = 'f' AND co.confdeltype = 'c' AND ${DE_NEGOCIO} ORDER BY 1`);
    expect(rows.map((r) => r.llave)).toEqual([
      'asignaciones_limpieza_habitacion',
      'estados_habitacion_habitacion',
      'precios_temporada_temporada',
      'precios_temporada_tipo',
      'tarifas_base_tipo',
    ]);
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
