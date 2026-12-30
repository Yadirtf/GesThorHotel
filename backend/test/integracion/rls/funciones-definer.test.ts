import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';
import { TABLAS_AISLADAS } from './tablas-aisladas';

/**
 * ADR-0012: las funciones SECURITY DEFINER son una excepción a ADR-0005 §1. Esta lista cerrada falla si
 * aparece una nueva en cualquier esquema, y vigila al rol gesthor_identidad que es su dueño.
 */
const admin = conectarBasePrueba();
afterAll(() => admin.pool.end());

const DEFINER_PERMITIDAS = [
  'plataforma.abrir_sesion:gesthor_identidad',
  'plataforma.abrir_sesion_otp:gesthor_identidad',
  'plataforma.abrir_sesion_pin:gesthor_identidad',
  // Entrar como el hotel, solo para mirar (#118, ADR-0044): exigen un operador y su código.
  'plataforma.abrir_soporte:gesthor_identidad',
  'plataforma.aceptar_invitacion:gesthor_identidad',
  'plataforma.activar_segundo_factor:gesthor_identidad',
  'plataforma.administra_sede:gesthor_identidad',
  // A qué empresa pertenece una referencia de Wompi (#76): solo ven su propia tabla.
  'plataforma.anotar_referencia_pago:gesthor_cobros',
  'plataforma.apagar_dispositivo:gesthor_identidad',
  'plataforma.atar_sesion:gesthor_identidad',
  // Copia cada evento al registro de actividad (#67, ADR-0016), con un rol que solo sabe insertar ahí.
  'plataforma.auditar_evento:gesthor_auditoria',
  'plataforma.auditar_sesion:gesthor_identidad',
  'plataforma.borrar_pin_con_codigo:gesthor_identidad',
  'plataforma.cerrar_sesion:gesthor_identidad',
  'plataforma.cerrar_soporte:gesthor_identidad',
  'plataforma.confirmar_cambio_celular:gesthor_identidad',
  'plataforma.consumir_desafio:gesthor_identidad',
  'plataforma.contar_intento_desafio:gesthor_identidad',
  'plataforma.contar_intento_pin:gesthor_identidad',
  'plataforma.contar_intento_reinscripcion:gesthor_identidad',
  // Hasta dónde llega quien arma su plan (#83, ADR-0022): suma uno, sin saber quién es.
  'plataforma.contar_paso:gesthor_conversion',
  'plataforma.contar_reautenticacion:gesthor_identidad',
  'plataforma.crear_cuenta:gesthor_identidad',
  'plataforma.crear_desafio:gesthor_identidad',
  // La lista de clientes de la consola (#112): solo para un operador, con un rol que solo lee.
  'plataforma.derechos_para_operador:gesthor_consola',
  'plataforma.dispositivos_de_sede:gesthor_identidad',
  'plataforma.emitir_token_invitacion:gesthor_identidad',
  // El hotel de un NIT, solo para un operador (#74).
  'plataforma.empresa_para_operador:gesthor_identidad',
  'plataforma.equipo_de_empresa:gesthor_identidad',
  'plataforma.evento_dispositivo:gesthor_identidad',
  'plataforma.evento_segundo_factor:gesthor_identidad',
  'plataforma.evento_soporte:gesthor_identidad',
  'plataforma.exige_segundo_factor:gesthor_identidad',
  // El disparador de pruebas y regalos de módulos (#74).
  'plataforma.exigir_operador_en_cortesia:gesthor_identidad',
  'plataforma.exigir_pertenencia:gesthor_identidad',
  'plataforma.guardar_mi_pin:gesthor_identidad',
  // Los planes y precios de la plataforma (#219, ADR-0020): repiten la comprobación de operador.
  'plataforma.guardar_oferta:gesthor_oferta',
  'plataforma.hotel_para_operador:gesthor_consola',
  'plataforma.hoteles_para_operador:gesthor_consola',
  'plataforma.iniciar_cambio_celular:gesthor_identidad',
  'plataforma.inscribir_dispositivo:gesthor_identidad',
  'plataforma.leer_conversion:gesthor_conversion',
  'plataforma.leer_credencial:gesthor_identidad',
  'plataforma.mi_cuenta:gesthor_identidad',
  'plataforma.mi_pin:gesthor_identidad',
  'plataforma.mi_segundo_factor:gesthor_identidad',
  'plataforma.operador_vigente:gesthor_identidad',
  'plataforma.pago_por_referencia:gesthor_cobros',
  'plataforma.personas_con_pin:gesthor_identidad',
  'plataforma.personas_del_dispositivo:gesthor_identidad',
  'plataforma.planes_para_operador:gesthor_consola',
  'plataforma.probar_reautenticacion:gesthor_identidad',
  'plataforma.publicar_oferta:gesthor_oferta',
  'plataforma.purgar_desafios:gesthor_identidad',
  'plataforma.purgar_invitaciones:gesthor_identidad',
  'plataforma.purgar_sesiones:gesthor_identidad',
  'plataforma.regenerar_codigos:gesthor_identidad',
  'plataforma.registrar_fallo_codigo:gesthor_identidad',
  'plataforma.registrar_fallo_pin:gesthor_identidad',
  'plataforma.registrar_fallo_reautenticacion:gesthor_identidad',
  'plataforma.registrar_pertenencia:gesthor_identidad',
  'plataforma.reservar_nit:gesthor_identidad',
  'plataforma.reservar_usuario:gesthor_identidad',
  'plataforma.restablecer_segundo_factor:gesthor_identidad',
  'plataforma.retirar_invitacion:gesthor_identidad',
  'plataforma.revocar_dispositivo:gesthor_identidad',
  'plataforma.rotar_sesion:gesthor_identidad',
  'plataforma.sesion_en_curso:gesthor_identidad',
  'plataforma.sesion_en_curso:gesthor_identidad',
  'plataforma.sesion_en_curso:gesthor_identidad',
  'plataforma.sesion_vigente:gesthor_identidad',
  'plataforma.sincronizar_pertenencia:gesthor_identidad',
  'plataforma.soporte_en_curso:gesthor_identidad',
  'plataforma.terminar_soporte:gesthor_identidad',
  'plataforma.terminar_soportes_vencidos:gesthor_identidad',
  'plataforma.usar_codigo_recuperacion:gesthor_identidad',
  'plataforma.ver_invitacion:gesthor_identidad',
];

const DUENOS = [
  'gesthor_identidad',
  'gesthor_auditoria',
  'gesthor_oferta',
  'gesthor_cobros',
  'gesthor_conversion',
  'gesthor_consola',
];

describe('funciones SECURITY DEFINER y gesthor_identidad', () => {
  it('son exactamente las de la lista, con su dueño y search_path fijo', async () => {
    const { rows } = await admin.pool.query<{ funcion: string; fija: boolean }>(`
      SELECT n.nspname || '.' || p.proname || ':' || r.rolname AS funcion,
             coalesce(p.proconfig @> ARRAY['search_path=pg_catalog'], false) AS fija
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        JOIN pg_roles r ON r.oid = p.proowner
        LEFT JOIN pg_depend d ON d.objid = p.oid AND d.deptype = 'e'
       WHERE p.prosecdef AND d.objid IS NULL
       ORDER BY 1`);
    expect(rows.map((r) => r.funcion)).toEqual(DEFINER_PERMITIDAS);
    expect(rows.every((r) => r.fija)).toBe(true);
  });

  // En Neon quien crea el rol queda con ADMIN, pero sin INHERIT ni SET: no puede usar sus permisos.
  it.each(DUENOS)('%s no entra, no salta RLS, no hereda y nadie usa sus permisos', async (rol) => {
    const { rows } = await admin.pool.query(
      `
      SELECT rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolinherit AS peligroso,
             EXISTS (SELECT 1 FROM pg_auth_members m
                      WHERE m.member = r.oid OR (m.roleid = r.oid AND (m.inherit_option OR m.set_option))) AS miembros,
             EXISTS (SELECT 1 FROM pg_namespace n WHERE has_schema_privilege(r.oid, n.oid, 'CREATE')) AS crea
        FROM pg_roles r WHERE rolname = $1`,
      [rol],
    );
    expect(rows).toEqual([{ peligroso: false, miembros: false, crea: false }]);
  });

  it.each(DUENOS)('%s solo es dueño de funciones, nunca de tablas ni esquemas', async (rol) => {
    const { rows } = await admin.pool.query(
      `
      SELECT c.relname FROM pg_class c JOIN pg_roles r ON r.oid = c.relowner WHERE r.rolname = $1
      UNION ALL
      SELECT n.nspname FROM pg_namespace n JOIN pg_roles r ON r.oid = n.nspowner WHERE r.rolname = $1`,
      [rol],
    );
    expect(rows).toEqual([]);
  });

  it('cada tabla con prueba propia de aislamiento la tiene de verdad', () => {
    for (const { pruebaPropia } of TABLAS_AISLADAS) {
      if (pruebaPropia !== undefined) expect(existsSync(join(__dirname, pruebaPropia))).toBe(true);
    }
  });
});
