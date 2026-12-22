import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';

/**
 * El esquema plataforma no tiene RLS (ADR-0005): cada permiso de los roles de la aplicación se concede
 * con su migración y se lista aquí. Lee los ACL del catálogo, así que cualquier permiso nuevo, aunque sea
 * de una sola columna o de una función, hace fallar la prueba hasta que se revise y se agregue.
 */
const admin = conectarBasePrueba();
afterAll(() => admin.pool.end());

const ROLES = [
  'gesthor_app',
  'gesthor_worker',
  'gesthor_lectura',
  'gesthor_identidad',
  'gesthor_sesion',
  'gesthor_auditoria',
];

const PERMISOS_ESPERADOS = [
  // gesthor_app: no lee cuentas ni emite sesiones; solo comprueba la del token y lee el perfil (#59,
  // ADR-0012), crea cuentas en el registro (#58) y escribe eventos (#54).
  ['gesthor_app', 'crear_cuenta', 'EXECUTE'],
  // Invitaciones (#61 parte B): reservar el usuario, emitir y retirar el token, siempre de su empresa.
  ['gesthor_app', 'emitir_token_invitacion', 'EXECUTE'],
  // Nombre y correo del equipo de su propia empresa (#61, ADR-0013).
  ['gesthor_app', 'equipo_de_empresa', 'EXECUTE'],
  ['gesthor_app', 'mi_cuenta', 'EXECUTE'],
  ['gesthor_app', 'outbox.carga', 'INSERT'],
  ['gesthor_app', 'outbox.ocurrido_en', 'INSERT'],
  ['gesthor_app', 'outbox.tipo', 'INSERT'],
  ['gesthor_app', 'outbox.version', 'INSERT'],
  ['gesthor_app', 'plataforma', 'USAGE'],
  // Retiro de invitaciones vencidas (#170): la función solo acepta fechas de hace 30 días o más.
  ['gesthor_app', 'purgar_invitaciones', 'EXECUTE'],
  ['gesthor_app', 'reservar_usuario', 'EXECUTE'],
  ['gesthor_app', 'retirar_invitacion', 'EXECUTE'],
  ['gesthor_app', 'sesion_vigente', 'EXECUTE'],
  // gesthor_auditoria: dueño de la función que copia cada evento (#67). Ni siquiera usa el esquema.
  ['gesthor_auditoria', 'auditar_evento', 'EXECUTE'],
  // gesthor_identidad: solo lo que necesitan sus funciones definer, de las que es dueño (#58, #59).
  ['gesthor_identidad', 'abrir_sesion', 'EXECUTE'],
  // Verificación en dos pasos (#62): sus tablas, sin DELETE salvo los desafíos, y sus funciones.
  ['gesthor_identidad', 'abrir_sesion_otp', 'EXECUTE'],
  ['gesthor_identidad', 'aceptar_invitacion', 'EXECUTE'],
  ['gesthor_identidad', 'activar_segundo_factor', 'EXECUTE'],
  ['gesthor_identidad', 'auditar_sesion', 'EXECUTE'],
  ['gesthor_identidad', 'cerrar_sesion', 'EXECUTE'],
  ['gesthor_identidad', 'codigos_recuperacion', 'INSERT'],
  ['gesthor_identidad', 'codigos_recuperacion', 'SELECT'],
  ['gesthor_identidad', 'codigos_recuperacion', 'UPDATE'],
  ['gesthor_identidad', 'confirmar_cambio_celular', 'EXECUTE'],
  ['gesthor_identidad', 'consumir_desafio', 'EXECUTE'],
  ['gesthor_identidad', 'contar_intento_desafio', 'EXECUTE'],
  ['gesthor_identidad', 'contar_intento_reinscripcion', 'EXECUTE'],
  ['gesthor_identidad', 'contar_reautenticacion', 'EXECUTE'],
  ['gesthor_identidad', 'crear_cuenta', 'EXECUTE'],
  ['gesthor_identidad', 'crear_desafio', 'EXECUTE'],
  ['gesthor_identidad', 'cuentas.correo', 'INSERT'],
  ['gesthor_identidad', 'cuentas.correo', 'SELECT'],
  ['gesthor_identidad', 'cuentas.creada_en', 'SELECT'],
  ['gesthor_identidad', 'cuentas.estado', 'INSERT'],
  ['gesthor_identidad', 'cuentas.estado', 'SELECT'],
  ['gesthor_identidad', 'cuentas.hash', 'INSERT'],
  ['gesthor_identidad', 'cuentas.hash', 'SELECT'],
  ['gesthor_identidad', 'cuentas.id', 'INSERT'],
  ['gesthor_identidad', 'cuentas.id', 'SELECT'],
  ['gesthor_identidad', 'cuentas.nombre', 'INSERT'],
  ['gesthor_identidad', 'cuentas.nombre', 'SELECT'],
  ['gesthor_identidad', 'desafios_acceso', 'DELETE'],
  ['gesthor_identidad', 'desafios_acceso', 'INSERT'],
  ['gesthor_identidad', 'desafios_acceso', 'SELECT'],
  ['gesthor_identidad', 'desafios_acceso', 'UPDATE'],
  ['gesthor_identidad', 'emitir_token_invitacion', 'EXECUTE'],
  ['gesthor_identidad', 'equipo_de_empresa', 'EXECUTE'],
  ['gesthor_identidad', 'evento_segundo_factor', 'EXECUTE'],
  ['gesthor_identidad', 'exige_segundo_factor', 'EXECUTE'],
  ['gesthor_identidad', 'exigir_pertenencia', 'EXECUTE'],
  ['gesthor_identidad', 'iniciar_cambio_celular', 'EXECUTE'],
  ['gesthor_identidad', 'leer_credencial', 'EXECUTE'],
  ['gesthor_identidad', 'mi_cuenta', 'EXECUTE'],
  ['gesthor_identidad', 'mi_segundo_factor', 'EXECUTE'],
  ['gesthor_identidad', 'nits_registrados.empresa_id', 'INSERT'],
  ['gesthor_identidad', 'nits_registrados.nit', 'INSERT'],
  ['gesthor_identidad', 'outbox.carga', 'INSERT'],
  ['gesthor_identidad', 'outbox.ocurrido_en', 'INSERT'],
  ['gesthor_identidad', 'outbox.tipo', 'INSERT'],
  ['gesthor_identidad', 'outbox.version', 'INSERT'],
  ['gesthor_identidad', 'pertenencias', 'INSERT'],
  ['gesthor_identidad', 'pertenencias', 'SELECT'],
  ['gesthor_identidad', 'pertenencias.activa', 'UPDATE'],
  ['gesthor_identidad', 'plataforma', 'USAGE'],
  ['gesthor_identidad', 'probar_reautenticacion', 'EXECUTE'],
  ['gesthor_identidad', 'purgar_desafios', 'EXECUTE'],
  ['gesthor_identidad', 'purgar_invitaciones', 'EXECUTE'],
  ['gesthor_identidad', 'purgar_sesiones', 'EXECUTE'],
  // DELETE de sesiones y refresh usados: solo para plataforma.purgar_sesiones (#153).
  ['gesthor_identidad', 'refresh_usados', 'DELETE'],
  ['gesthor_identidad', 'refresh_usados', 'INSERT'],
  ['gesthor_identidad', 'refresh_usados', 'SELECT'],
  ['gesthor_identidad', 'regenerar_codigos', 'EXECUTE'],
  ['gesthor_identidad', 'registrar_fallo_codigo', 'EXECUTE'],
  ['gesthor_identidad', 'registrar_fallo_reautenticacion', 'EXECUTE'],
  ['gesthor_identidad', 'registrar_pertenencia', 'EXECUTE'],
  ['gesthor_identidad', 'reservar_nit', 'EXECUTE'],
  ['gesthor_identidad', 'reservar_usuario', 'EXECUTE'],
  ['gesthor_identidad', 'restablecer_segundo_factor', 'EXECUTE'],
  ['gesthor_identidad', 'retirar_invitacion', 'EXECUTE'],
  ['gesthor_identidad', 'rotar_sesion', 'EXECUTE'],
  ['gesthor_identidad', 'segundos_factores', 'DELETE'],
  ['gesthor_identidad', 'segundos_factores', 'INSERT'],
  ['gesthor_identidad', 'segundos_factores', 'SELECT'],
  ['gesthor_identidad', 'segundos_factores', 'UPDATE'],
  ['gesthor_identidad', 'sesion_vigente', 'EXECUTE'],
  ['gesthor_identidad', 'sesiones', 'DELETE'],
  ['gesthor_identidad', 'sesiones', 'INSERT'],
  ['gesthor_identidad', 'sesiones', 'SELECT'],
  ['gesthor_identidad', 'sesiones.hash_refresh', 'UPDATE'],
  ['gesthor_identidad', 'sesiones.motivo_revocacion', 'UPDATE'],
  ['gesthor_identidad', 'sesiones.revocada_en', 'UPDATE'],
  ['gesthor_identidad', 'sesiones.usada_en', 'UPDATE'],
  ['gesthor_identidad', 'sincronizar_pertenencia', 'EXECUTE'],
  ['gesthor_identidad', 'tokens_invitacion', 'DELETE'],
  ['gesthor_identidad', 'tokens_invitacion', 'INSERT'],
  ['gesthor_identidad', 'tokens_invitacion', 'SELECT'],
  ['gesthor_identidad', 'tokens_invitacion', 'UPDATE'],
  ['gesthor_identidad', 'usar_codigo_recuperacion', 'EXECUTE'],
  ['gesthor_identidad', 'usuarios', 'DELETE'],
  ['gesthor_identidad', 'usuarios', 'INSERT'],
  ['gesthor_identidad', 'usuarios', 'SELECT'],
  ['gesthor_identidad', 'usuarios', 'UPDATE'],
  ['gesthor_identidad', 'ver_invitacion', 'EXECUTE'],
  // gesthor_sesion: el único que lee credenciales y abre, rota y cierra sesiones, y lleva los frenos (#59).
  ['gesthor_sesion', 'abrir_sesion', 'EXECUTE'],
  // Ver y aceptar una invitación por su token, sin sesión (#61 parte B).
  ['gesthor_sesion', 'aceptar_invitacion', 'EXECUTE'],
  // Segundo paso de entrar (#62): desafíos, códigos y su purga, solo por sus funciones.
  ['gesthor_sesion', 'activar_segundo_factor', 'EXECUTE'],
  ['gesthor_sesion', 'cerrar_sesion', 'EXECUTE'],
  ['gesthor_sesion', 'confirmar_cambio_celular', 'EXECUTE'],
  ['gesthor_sesion', 'consumir_desafio', 'EXECUTE'],
  ['gesthor_sesion', 'contar_intento_desafio', 'EXECUTE'],
  ['gesthor_sesion', 'contar_intento_reinscripcion', 'EXECUTE'],
  ['gesthor_sesion', 'contar_reautenticacion', 'EXECUTE'],
  ['gesthor_sesion', 'crear_desafio', 'EXECUTE'],
  ['gesthor_sesion', 'frenos_acceso', 'DELETE'],
  ['gesthor_sesion', 'frenos_acceso', 'INSERT'],
  ['gesthor_sesion', 'frenos_acceso', 'SELECT'],
  ['gesthor_sesion', 'frenos_acceso', 'UPDATE'],
  ['gesthor_sesion', 'iniciar_cambio_celular', 'EXECUTE'],
  ['gesthor_sesion', 'leer_credencial', 'EXECUTE'],
  ['gesthor_sesion', 'mi_segundo_factor', 'EXECUTE'],
  ['gesthor_sesion', 'plataforma', 'USAGE'],
  ['gesthor_sesion', 'purgar_desafios', 'EXECUTE'],
  ['gesthor_sesion', 'purgar_sesiones', 'EXECUTE'],
  ['gesthor_sesion', 'regenerar_codigos', 'EXECUTE'],
  ['gesthor_sesion', 'registrar_fallo_codigo', 'EXECUTE'],
  ['gesthor_sesion', 'registrar_fallo_reautenticacion', 'EXECUTE'],
  ['gesthor_sesion', 'restablecer_segundo_factor', 'EXECUTE'],
  ['gesthor_sesion', 'rotar_sesion', 'EXECUTE'],
  // El tope suave por correo (#153) también es solo suyo.
  ['gesthor_sesion', 'topes_correo', 'DELETE'],
  ['gesthor_sesion', 'topes_correo', 'INSERT'],
  ['gesthor_sesion', 'topes_correo', 'SELECT'],
  ['gesthor_sesion', 'topes_correo', 'UPDATE'],
  ['gesthor_sesion', 'usar_codigo_recuperacion', 'EXECUTE'],
  ['gesthor_sesion', 'ver_invitacion', 'EXECUTE'],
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
