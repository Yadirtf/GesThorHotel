import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';

/**
 * El esquema plataforma no tiene RLS (ADR-0005): cada permiso de los roles de la aplicación se concede
 * con su migración y se lista aquí. Lee los ACL del catálogo, así que cualquier permiso nuevo, aunque sea
 * de una sola columna o de una función, hace fallar la prueba hasta que se revise y se agregue.
 */
const admin = conectarBasePrueba();
afterAll(() => admin.pool.end());

const ROLES = ['gesthor_app', 'gesthor_worker', 'gesthor_lectura'];

const PERMISOS_ESPERADOS = [
  // gesthor_app solo escribe eventos (#54): la empresa y el estado los fija la base.
  ['gesthor_app', 'outbox.carga', 'INSERT'],
  ['gesthor_app', 'outbox.ocurrido_en', 'INSERT'],
  ['gesthor_app', 'outbox.tipo', 'INSERT'],
  ['gesthor_app', 'outbox.version', 'INSERT'],
  ['gesthor_app', 'plataforma', 'USAGE'],
  // gesthor_worker publica eventos, crea y cierra entregas y registra intentos (#54).
  ['gesthor_worker', 'entregas', 'INSERT'],
  ['gesthor_worker', 'entregas', 'SELECT'],
  ['gesthor_worker', 'entregas.abandonada_en', 'UPDATE'],
  ['gesthor_worker', 'entregas.en_curso_hasta', 'UPDATE'],
  ['gesthor_worker', 'entregas.encolada_en', 'UPDATE'],
  ['gesthor_worker', 'entregas.procesada_en', 'UPDATE'],
  ['gesthor_worker', 'entregas.reclamo_id', 'UPDATE'],
  ['gesthor_worker', 'intentos_evento', 'INSERT'],
  ['gesthor_worker', 'intentos_evento', 'SELECT'],
  ['gesthor_worker', 'outbox', 'SELECT'],
  ['gesthor_worker', 'outbox.intentos_publicacion', 'UPDATE'],
  ['gesthor_worker', 'outbox.publicado_en', 'UPDATE'],
  ['gesthor_worker', 'outbox.siguiente_intento_en', 'UPDATE'],
  ['gesthor_worker', 'outbox.ultimo_error', 'UPDATE'],
  ['gesthor_worker', 'plataforma', 'USAGE'],
];

describe('permisos en el esquema plataforma', () => {
  it('son exactamente los concedidos por las migraciones', async () => {
    const { rows } = await admin.pool.query<{ rol: string; objeto: string; permiso: string }>(
      `WITH acl AS (
         SELECT c.relname AS objeto, c.relacl AS acl FROM pg_class c
           JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'plataforma'
         UNION ALL
         SELECT c.relname || '.' || t.attname, t.attacl FROM pg_attribute t
           JOIN pg_class c ON c.oid = t.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'plataforma'
         UNION ALL
         SELECT p.proname, p.proacl FROM pg_proc p
           JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'plataforma'
         UNION ALL
         SELECT nspname, nspacl FROM pg_namespace WHERE nspname = 'plataforma'
       )
       SELECT r.rolname AS rol, acl.objeto, a.privilege_type AS permiso
         FROM acl, aclexplode(acl.acl) a JOIN pg_roles r ON r.oid = a.grantee
        WHERE r.rolname = ANY($1)
        ORDER BY 1, 2, 3`,
      [ROLES],
    );
    expect(rows.map((f) => [f.rol, f.objeto, f.permiso])).toEqual(PERMISOS_ESPERADOS);
  });
});
