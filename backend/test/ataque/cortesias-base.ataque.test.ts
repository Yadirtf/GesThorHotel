import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { cuentaDe } from './apoyo-auditoria';
import { fotoDerechos, limpiarDerechos, nitDe } from './apoyo-cortesias';
import { entrarCon, type Sesion, sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { usarIpsDesde } from './cliente';

/** Pruebas y regalos (#74) para quien ya tiene SQL con un rol de la API: la función, el disparador y lo de 0032. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const ROLES = ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'];
let op: Sesion & { cuentaId: string };
let dueno: Sesion;
let cuentaB: string;
let nitB: string;

usarIpsDesde(233);
beforeAll(async () => {
  await quitarOperadores();
  await limpiarDerechos();
  op = await operador(hotelA.administrador);
  dueno = await entrarCon(hotelB);
  cuentaB = await cuentaDe(hotelB.miembroId);
  nitB = await nitDe(hotelB);
});
afterAll(quitarOperadores);

/** Con el rol y el contexto que elija el atacante, siempre deshecho: las filas, o el código del rechazo. */
async function probar(
  sql: string,
  { rol = 'gesthor_app', usuario = cuentaB, empresa = hotelB.empresaId, sede = hotelB.sedeId } = {},
) {
  const conexion = conectarComoApp(rol);
  const cliente = await conexion.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      `SELECT set_config('app.usuario_id', $1, true), set_config('app.empresa_id', $2, true),
              set_config('app.sede_id', $3, true), set_config('app.sedes', $3, true)`,
      [usuario, empresa, sede],
    );
    const r = await cliente.query<Record<string, unknown>>(sql);
    await cliente.query('SET CONSTRAINTS ALL IMMEDIATE');
    return r.rows;
  } catch (error) {
    return (error as { code?: string }).code ?? 'sin código';
  } finally {
    await cliente.query('ROLLBACK');
    cliente.release();
    await conexion.pool.end();
  }
}

const buscarSql = (sid: string | null, nit = nitB) =>
  `SELECT plataforma.empresa_para_operador(${sid === null ? 'NULL' : `'${sid}'`}, '${nit}') AS id`;
/** Un regalo en regla para la sede del contexto; cada ataque cambia algo. */
const regalo = (cambios: Record<string, string> = {}, tabla = 'movimientos_derecho') => {
  const fila: Record<string, string> = {
    empresa_id: `'${hotelB.empresaId}'`,
    sede_id: `'${hotelB.sedeId}'`,
    modulo: `'servicios'`,
    tipo: `'otorgar'`,
    origen: `'regalo'`,
    desde: 'now()',
    vence_en: `now() + interval '5 days'`,
    motivo: `'ataque'`,
    solicitud_id: 'gen_random_uuid()',
    ...cambios,
  };
  return `INSERT INTO ${tabla} (${Object.keys(fila).join(', ')}) VALUES (${Object.values(fila).join(', ')})`;
};

describe('empresa_para_operador', () => {
  it('sin la sesión de una operadora, o fuera de su contexto, no dice nada: ni si el NIT existe', async () => {
    for (const [sid, usuario, empresa] of [
      [null, cuentaB, hotelB.empresaId],
      [randomUUID(), op.cuentaId, hotelA.empresaId],
      [sidDe(dueno.token), cuentaB, hotelB.empresaId],
      [sidDe(dueno.token), op.cuentaId, hotelA.empresaId],
      [sidDe(op.token), '', ''],
      [sidDe(op.token), cuentaB, hotelB.empresaId],
      [sidDe(op.token), op.cuentaId, hotelB.empresaId],
    ] as const)
      for (const nit of [nitB, '899999068'])
        expect(await probar(buscarSql(sid, nit), { usuario, empresa }), `${sid}`).toBe(SIN_PERMISO);
  });

  it('con la suya, un NIT exacto da una empresa; los comodines, ninguna; y los demás roles no la llaman', async () => {
    const mia = { usuario: op.cuentaId, empresa: hotelA.empresaId };
    const sid = sidDe(op.token);
    expect(await probar(buscarSql(sid), mia)).toEqual([{ id: hotelB.empresaId }]);
    for (const nit of ['%', `${nitB.slice(0, -1)}_`, '', `${nitB} `])
      expect(await probar(buscarSql(sid, nit), mia), nit).toEqual([{ id: null }]);
    for (const rol of ROLES.slice(1))
      expect(await probar(buscarSql(sid), { ...mia, rol }), rol).toBe(SIN_PERMISO);
  });

  it('la lista de NIT registrados no se lee por fuera, ni se cambian la función o el disparador', async () => {
    for (const rol of ROLES)
      for (const sql of [
        'SELECT nit FROM plataforma.nits_registrados',
        'SELECT empresa_id FROM plataforma.nits_registrados LIMIT 1',
        'ALTER FUNCTION plataforma.empresa_para_operador(uuid, text) OWNER TO CURRENT_USER',
        'CREATE FUNCTION plataforma.ataque() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$',
        'ALTER TABLE movimientos_derecho DISABLE TRIGGER exigir_operador',
        'DROP TRIGGER exigir_operador ON movimientos_derecho',
        'SET LOCAL session_replication_role = replica',
        'DROP INDEX movimientos_derecho_prueba_unica',
      ])
        expect(await probar(sql, { rol }), `${rol}: ${sql}`).toBe(SIN_PERMISO);
  });

  it('las funciones nuevas fijan su search_path y PUBLIC no las ejecuta', async () => {
    const filas = await consultar(
      `SELECT proname, proconfig, pg_get_userbyid(proowner) AS duena,
              has_function_privilege('public', p.oid, 'EXECUTE') AS publica
         FROM pg_proc p WHERE proname IN ('empresa_para_operador', 'exigir_operador_en_cortesia')`,
      [],
    );
    expect(filas).toHaveLength(2);
    for (const f of filas)
      expect(f).toMatchObject({
        proconfig: ['search_path=pg_catalog'],
        duena: 'gesthor_identidad',
        publica: false,
      });
  });
});

describe('regalarse un módulo', () => {
  it('control: con la cuenta de una operadora la base lo admite; así lo demás lo frena el disparador', async () => {
    expect(await probar(regalo(), { usuario: op.cuentaId })).toEqual([]);
  });

  it('firmado por un hotel, por nadie conocido o diciendo ser otro: rechazado', async () => {
    const antes = await fotoDerechos();
    for (const origen of [`'regalo'`, `'prueba'`]) {
      expect(await probar(regalo({ origen }))).toBe(SIN_PERMISO);
      expect(await probar(regalo({ origen }), { usuario: randomUUID() })).toBe(SIN_PERMISO);
    }
    for (const [cambios, codigo] of [
      [{ actor_id: `'${op.cuentaId}'` }, SIN_PERMISO],
      [{ creado_en: 'now()' }, SIN_PERMISO],
      [{ origen: `'Regalo'` }, '23514'],
      [{ origen: `'suscripcion'` }, '23514'],
      [{ origen: `'suscripcion'`, pago_ref: `'x'` }, '23514'],
      [{ solicitud_id: 'NULL' }, '23514'],
      [{ vence_en: 'NULL' }, '23514'],
      [{ tipo: `'revocar'`, vence_en: 'NULL' }, '23514'],
      [{ sede_id: `'${hotelB.sedeSinRol}'` }, SIN_PERMISO],
      [{ empresa_id: `'${hotelA.empresaId}'` }, SIN_PERMISO],
    ] as const)
      expect(await probar(regalo(cambios)), JSON.stringify(cambios)).toBe(codigo);
    expect(await fotoDerechos()).toEqual(antes);
  });

  it('ni con una tabla o un esquema propios que tapen a los operadores, ni con ON CONFLICT o CTE', async () => {
    for (const sql of [
      `CREATE TEMP TABLE operadores AS SELECT '${cuentaB}'::uuid AS cuenta_id;
       SET LOCAL search_path = pg_temp, public; ${regalo({}, 'public.movimientos_derecho')}`,
      `${regalo()} ON CONFLICT DO NOTHING`,
      `WITH x AS (${regalo()} RETURNING 1) SELECT * FROM x`,
      `INSERT INTO plataforma.operadores (cuenta_id) VALUES ('${cuentaB}'); ${regalo()}`,
    ])
      expect(await probar(sql), sql).toBe(SIN_PERMISO);
  });

  it('una solicitud guardada no se retoca ni se borra, ni con la cuenta de la operadora', async () => {
    for (const sql of [
      'UPDATE movimientos_derecho SET solicitud_id = gen_random_uuid()',
      "UPDATE movimientos_derecho SET vence_en = 'infinity'",
      'DELETE FROM movimientos_derecho',
    ])
      expect(await probar(sql, { usuario: op.cuentaId }), sql).toBe(SIN_PERMISO);
  });
});
