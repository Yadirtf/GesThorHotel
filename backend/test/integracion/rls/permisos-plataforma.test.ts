import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';
import { PERMISOS_IDENTIDAD } from './permisos-identidad';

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
  'gesthor_cobros',
  'gesthor_consola',
  'gesthor_conversion',
  'gesthor_oferta',
];

const PERMISOS_ESPERADOS = [
  // gesthor_app: no lee cuentas ni emite sesiones; solo comprueba la del token y lee el perfil (#59,
  // ADR-0012), crea cuentas en el registro (#58) y escribe eventos (#54).
  ['gesthor_app', 'contar_paso', 'EXECUTE'],
  ['gesthor_app', 'crear_cuenta', 'EXECUTE'],
  // La lista de clientes (#112), solo para un operador.
  ['gesthor_app', 'derechos_para_operador', 'EXECUTE'],
  // Invitaciones (#61 parte B): reservar el usuario, emitir y retirar el token, siempre de su empresa.
  ['gesthor_app', 'emitir_token_invitacion', 'EXECUTE'],
  // El hotel de un NIT, solo para un operador (#74).
  ['gesthor_app', 'empresa_para_operador', 'EXECUTE'],
  // Nombre y correo del equipo de su propia empresa (#61, ADR-0013).
  ['gesthor_app', 'equipo_de_empresa', 'EXECUTE'],
  // La oferta de planes (#219): la lee y la cambia solo por funciones que exigen un operador.
  ['gesthor_app', 'guardar_oferta', 'EXECUTE'],
  ['gesthor_app', 'hotel_para_operador', 'EXECUTE'],
  ['gesthor_app', 'hoteles_para_operador', 'EXECUTE'],
  ['gesthor_app', 'leer_conversion', 'EXECUTE'],
  ['gesthor_app', 'mi_cuenta', 'EXECUTE'],
  ['gesthor_app', 'oferta_planes', 'SELECT'],
  ['gesthor_app', 'oferta_sueltos', 'SELECT'],
  ['gesthor_app', 'ofertas', 'SELECT'],
  ['gesthor_app', 'operador_vigente', 'EXECUTE'],
  ['gesthor_app', 'outbox.carga', 'INSERT'],
  ['gesthor_app', 'outbox.ocurrido_en', 'INSERT'],
  ['gesthor_app', 'outbox.tipo', 'INSERT'],
  ['gesthor_app', 'outbox.version', 'INSERT'],
  ['gesthor_app', 'pago_por_referencia', 'EXECUTE'],
  ['gesthor_app', 'planes_para_operador', 'EXECUTE'],
  ['gesthor_app', 'plataforma', 'USAGE'],
  ['gesthor_app', 'publicar_oferta', 'EXECUTE'],
  // Retiro de invitaciones vencidas (#170): la función solo acepta fechas de hace 30 días o más.
  ['gesthor_app', 'purgar_invitaciones', 'EXECUTE'],
  ['gesthor_app', 'reservar_usuario', 'EXECUTE'],
  ['gesthor_app', 'retirar_invitacion', 'EXECUTE'],
  ['gesthor_app', 'sesion_en_curso', 'EXECUTE'],
  ['gesthor_app', 'sesion_en_curso', 'EXECUTE'],
  ['gesthor_app', 'sesion_en_curso', 'EXECUTE'],
  ['gesthor_app', 'sesion_vigente', 'EXECUTE'],
  // El soporte de GesThorHotel (#118): la API de negocio solo comprueba que siga en curso, no lo abre.
  ['gesthor_app', 'soporte_en_curso', 'EXECUTE'],
  // gesthor_auditoria: dueño de la función que copia cada evento (#67). Ni siquiera usa el esquema.
  ['gesthor_auditoria', 'auditar_evento', 'EXECUTE'],
  // gesthor_cobros: dueño de las dos funciones que saben de quién es un pago (#76). No llega a ninguna tabla de negocio.
  ['gesthor_cobros', 'anotar_referencia_pago', 'EXECUTE'],
  ['gesthor_cobros', 'pago_por_referencia', 'EXECUTE'],
  ['gesthor_cobros', 'plataforma', 'USAGE'],
  ['gesthor_cobros', 'referencias_pago', 'INSERT'],
  ['gesthor_cobros', 'referencias_pago', 'SELECT'],
  // gesthor_consola: dueño de las lecturas entre hoteles de la consola (#112). Solo lee, por columna, y nunca el NIT.
  ['gesthor_consola', 'derechos_para_operador', 'EXECUTE'],
  ['gesthor_consola', 'hotel_para_operador', 'EXECUTE'],
  ['gesthor_consola', 'hoteles_para_operador', 'EXECUTE'],
  ['gesthor_consola', 'nits_registrados.empresa_id', 'SELECT'],
  ['gesthor_consola', 'nits_registrados.registrado_en', 'SELECT'],
  ['gesthor_consola', 'oferta_planes.nombre', 'SELECT'],
  ['gesthor_consola', 'oferta_planes.numero', 'SELECT'],
  ['gesthor_consola', 'oferta_planes.plan_id', 'SELECT'],
  ['gesthor_consola', 'operador_vigente', 'EXECUTE'],
  ['gesthor_consola', 'planes_para_operador', 'EXECUTE'],
  ['gesthor_consola', 'plataforma', 'USAGE'],
  // gesthor_conversion: suma y lee los conteos del armador (#83). No puede borrarlos ni cambiar de qué día son.
  ['gesthor_conversion', 'contar_paso', 'EXECUTE'],
  ['gesthor_conversion', 'conversion_diaria', 'INSERT'],
  ['gesthor_conversion', 'conversion_diaria', 'SELECT'],
  ['gesthor_conversion', 'conversion_diaria.veces', 'UPDATE'],
  ['gesthor_conversion', 'leer_conversion', 'EXECUTE'],
  ['gesthor_conversion', 'operador_vigente', 'EXECUTE'],
  ['gesthor_conversion', 'plataforma', 'USAGE'],
  ...PERMISOS_IDENTIDAD,
  // gesthor_oferta: dueño de las dos funciones que cambian la oferta (#219). Ni nombra operadores ni borra publicaciones.
  ['gesthor_oferta', 'guardar_oferta', 'EXECUTE'],
  ['gesthor_oferta', 'oferta_planes', 'DELETE'],
  ['gesthor_oferta', 'oferta_planes', 'INSERT'],
  ['gesthor_oferta', 'oferta_planes', 'SELECT'],
  ['gesthor_oferta', 'oferta_sueltos', 'DELETE'],
  ['gesthor_oferta', 'oferta_sueltos', 'INSERT'],
  ['gesthor_oferta', 'oferta_sueltos', 'SELECT'],
  ['gesthor_oferta', 'ofertas', 'INSERT'],
  ['gesthor_oferta', 'ofertas', 'SELECT'],
  ['gesthor_oferta', 'ofertas.revision', 'UPDATE'],
  ['gesthor_oferta', 'operador_vigente', 'EXECUTE'],
  ['gesthor_oferta', 'plataforma', 'USAGE'],
  ['gesthor_oferta', 'publicar_oferta', 'EXECUTE'],
  // gesthor_sesion: el único que lee credenciales y abre, rota y cierra sesiones, y lleva los frenos (#59).
  ['gesthor_sesion', 'abrir_sesion', 'EXECUTE'],
  ['gesthor_sesion', 'abrir_sesion_pin', 'EXECUTE'],
  ['gesthor_sesion', 'abrir_soporte', 'EXECUTE'],
  // Ver y aceptar una invitación por su token, sin sesión (#61 parte B).
  ['gesthor_sesion', 'aceptar_invitacion', 'EXECUTE'],
  // Segundo paso de entrar (#62): desafíos, códigos y su purga, solo por sus funciones.
  ['gesthor_sesion', 'activar_segundo_factor', 'EXECUTE'],
  ['gesthor_sesion', 'atar_sesion', 'EXECUTE'],
  ['gesthor_sesion', 'cerrar_sesion', 'EXECUTE'],
  ['gesthor_sesion', 'cerrar_soporte', 'EXECUTE'],
  ['gesthor_sesion', 'confirmar_cambio_celular', 'EXECUTE'],
  ['gesthor_sesion', 'consumir_desafio', 'EXECUTE'],
  ['gesthor_sesion', 'contar_intento_desafio', 'EXECUTE'],
  ['gesthor_sesion', 'contar_intento_pin', 'EXECUTE'],
  ['gesthor_sesion', 'contar_intento_reinscripcion', 'EXECUTE'],
  ['gesthor_sesion', 'contar_reautenticacion', 'EXECUTE'],
  ['gesthor_sesion', 'crear_desafio', 'EXECUTE'],
  ['gesthor_sesion', 'dispositivos_de_sede', 'EXECUTE'],
  ['gesthor_sesion', 'frenos_acceso', 'DELETE'],
  ['gesthor_sesion', 'frenos_acceso', 'INSERT'],
  ['gesthor_sesion', 'frenos_acceso', 'SELECT'],
  ['gesthor_sesion', 'frenos_acceso', 'UPDATE'],
  ['gesthor_sesion', 'guardar_mi_pin', 'EXECUTE'],
  ['gesthor_sesion', 'iniciar_cambio_celular', 'EXECUTE'],
  ['gesthor_sesion', 'inscribir_dispositivo', 'EXECUTE'],
  ['gesthor_sesion', 'leer_credencial', 'EXECUTE'],
  ['gesthor_sesion', 'mi_pin', 'EXECUTE'],
  ['gesthor_sesion', 'mi_segundo_factor', 'EXECUTE'],
  ['gesthor_sesion', 'personas_del_dispositivo', 'EXECUTE'],
  ['gesthor_sesion', 'plataforma', 'USAGE'],
  ['gesthor_sesion', 'purgar_desafios', 'EXECUTE'],
  ['gesthor_sesion', 'purgar_sesiones', 'EXECUTE'],
  ['gesthor_sesion', 'regenerar_codigos', 'EXECUTE'],
  ['gesthor_sesion', 'registrar_fallo_codigo', 'EXECUTE'],
  ['gesthor_sesion', 'registrar_fallo_pin', 'EXECUTE'],
  ['gesthor_sesion', 'registrar_fallo_reautenticacion', 'EXECUTE'],
  ['gesthor_sesion', 'restablecer_segundo_factor', 'EXECUTE'],
  ['gesthor_sesion', 'revocar_dispositivo', 'EXECUTE'],
  ['gesthor_sesion', 'rotar_sesion', 'EXECUTE'],
  ['gesthor_sesion', 'terminar_soportes_vencidos', 'EXECUTE'],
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
