import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';

/**
 * El esquema plataforma no tiene RLS (ADR-0005): cada permiso de los roles de la aplicación se concede
 * con su migración y se lista aquí. Lee los ACL del catálogo, así que cualquier permiso nuevo, aunque sea
 * de una sola columna o de una función, hace fallar la prueba hasta que se revise y se agregue.
 */
const admin = conectarBasePrueba();
afterAll(() => admin.pool.end());

const ROLES = ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_identidad'];

const PERMISOS_ESPERADOS = [
  // gesthor_app: sesiones y cuentas solo por funciones de gesthor_identidad (#58, #59, ADR-0012); escribe
  // eventos (#54) y lleva los frenos de acceso, que no guardan datos de cuentas (#59).
  ['gesthor_app', 'abrir_sesion', 'EXECUTE'],
  ['gesthor_app', 'cerrar_sesion', 'EXECUTE'],
  ['gesthor_app', 'crear_cuenta', 'EXECUTE'],
  ['gesthor_app', 'frenos_acceso', 'DELETE'],
  ['gesthor_app', 'frenos_acceso', 'INSERT'],
  ['gesthor_app', 'frenos_acceso', 'SELECT'],
  ['gesthor_app', 'frenos_acceso', 'UPDATE'],
  ['gesthor_app', 'leer_credencial', 'EXECUTE'],
  ['gesthor_app', 'mi_cuenta', 'EXECUTE'],
  ['gesthor_app', 'outbox.carga', 'INSERT'],
  ['gesthor_app', 'outbox.ocurrido_en', 'INSERT'],
  ['gesthor_app', 'outbox.tipo', 'INSERT'],
  ['gesthor_app', 'outbox.version', 'INSERT'],
  ['gesthor_app', 'plataforma', 'USAGE'],
  ['gesthor_app', 'rotar_sesion', 'EXECUTE'],
  ['gesthor_app', 'sesion_vigente', 'EXECUTE'],
  // gesthor_identidad: solo lo que necesitan sus funciones definer, de las que es dueño (#58, #59).
  ['gesthor_identidad', 'abrir_sesion', 'EXECUTE'],
  ['gesthor_identidad', 'cerrar_sesion', 'EXECUTE'],
  ['gesthor_identidad', 'crear_cuenta', 'EXECUTE'],
  ['gesthor_identidad', 'cuentas.correo', 'INSERT'],
  ['gesthor_identidad', 'cuentas.correo', 'SELECT'],
  ['gesthor_identidad', 'cuentas.creada_en', 'SELECT'],
  ['gesthor_identidad', 'cuentas.estado', 'SELECT'],
  ['gesthor_identidad', 'cuentas.hash', 'INSERT'],
  ['gesthor_identidad', 'cuentas.hash', 'SELECT'],
  ['gesthor_identidad', 'cuentas.id', 'INSERT'],
  ['gesthor_identidad', 'cuentas.id', 'SELECT'],
  ['gesthor_identidad', 'cuentas.nombre', 'INSERT'],
  ['gesthor_identidad', 'cuentas.nombre', 'SELECT'],
  ['gesthor_identidad', 'exigir_pertenencia', 'EXECUTE'],
  ['gesthor_identidad', 'leer_credencial', 'EXECUTE'],
  ['gesthor_identidad', 'mi_cuenta', 'EXECUTE'],
  ['gesthor_identidad', 'nits_registrados.empresa_id', 'INSERT'],
  ['gesthor_identidad', 'nits_registrados.nit', 'INSERT'],
  ['gesthor_identidad', 'pertenencias', 'INSERT'],
  ['gesthor_identidad', 'pertenencias', 'SELECT'],
  ['gesthor_identidad', 'pertenencias.activa', 'UPDATE'],
  ['gesthor_identidad', 'plataforma', 'USAGE'],
  ['gesthor_identidad', 'refresh_usados', 'INSERT'],
  ['gesthor_identidad', 'refresh_usados', 'SELECT'],
  ['gesthor_identidad', 'registrar_pertenencia', 'EXECUTE'],
  ['gesthor_identidad', 'reservar_nit', 'EXECUTE'],
  ['gesthor_identidad', 'rotar_sesion', 'EXECUTE'],
  ['gesthor_identidad', 'sesion_vigente', 'EXECUTE'],
  ['gesthor_identidad', 'sesiones', 'INSERT'],
  ['gesthor_identidad', 'sesiones', 'SELECT'],
  ['gesthor_identidad', 'sesiones.hash_refresh', 'UPDATE'],
  ['gesthor_identidad', 'sesiones.motivo_revocacion', 'UPDATE'],
  ['gesthor_identidad', 'sesiones.revocada_en', 'UPDATE'],
  ['gesthor_identidad', 'sesiones.usada_en', 'UPDATE'],
  ['gesthor_identidad', 'sincronizar_pertenencia', 'EXECUTE'],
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
