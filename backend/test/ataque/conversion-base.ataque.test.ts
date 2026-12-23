import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { fotoConversion, NOMBRES, vaciar } from './apoyo-conversion';
import { cuentaDe } from './apoyo-auditoria';
import { entrarCon, type Sesion, sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { usarIpsDesde } from './cliente';

/** La conversión (#83) para quien ya tiene SQL con un rol de la API: tabla y funciones de 0036. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const ROLES = ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'];
const HOY = `(now() AT TIME ZONE 'America/Bogota')::date`;
let op: Sesion & { cuentaId: string };
let dueno: Sesion;

usarIpsDesde(192);
beforeAll(async () => {
  await quitarOperadores();
  op = await operador(hotelA.administrador);
  dueno = await entrarCon(hotelB);
  await vaciar();
  await consultar(
    `INSERT INTO plataforma.conversion_diaria VALUES (${HOY}, 'cuenta-creada', 7)`,
    [],
  );
});
afterAll(async () => {
  await quitarOperadores();
  await vaciar();
});

/** Como el rol y el contexto que elija el atacante, siempre deshecho: las filas, o el código del rechazo. */
async function probar(rol: string, sql: string, usuario = '', empresa = '') {
  const conexion = conectarComoApp(rol);
  const cliente = await conexion.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      `SELECT set_config('app.usuario_id', $1, true), set_config('app.empresa_id', $2, true)`,
      [usuario, empresa],
    );
    return (await cliente.query<Record<string, unknown>>(sql)).rows;
  } catch (error) {
    return (error as { code?: string }).code ?? 'sin código';
  } finally {
    await cliente.query('ROLLBACK');
    cliente.release();
    await conexion.pool.end();
  }
}
const leerSql = (sid: string | null, dias: number | null = 7) =>
  `SELECT * FROM plataforma.leer_conversion(${sid === null ? 'NULL' : `'${sid}'`}, ${dias})`;

describe('la tabla', () => {
  it('ningún rol de la API la lee ni la cambia, ni con el contexto de la operadora', async () => {
    const antes = await fotoConversion();
    for (const rol of ROLES)
      for (const sql of [
        'SELECT * FROM plataforma.conversion_diaria',
        'SELECT count(*) FROM plataforma.conversion_diaria',
        'SELECT paso FROM plataforma.conversion_diaria FOR UPDATE',
        `INSERT INTO plataforma.conversion_diaria VALUES (${HOY}, 'armador-precio', 1)`,
        'UPDATE plataforma.conversion_diaria SET veces = 1',
        'DELETE FROM plataforma.conversion_diaria',
        'TRUNCATE plataforma.conversion_diaria',
        'COPY plataforma.conversion_diaria TO STDOUT',
        'LOCK TABLE plataforma.conversion_diaria IN ACCESS SHARE MODE',
        'ALTER TABLE plataforma.conversion_diaria ADD ip text',
        'DROP TABLE plataforma.conversion_diaria',
        'ALTER FUNCTION plataforma.contar_paso(text) RESET ALL',
      ])
        expect(await probar(rol, sql, op.cuentaId, hotelA.empresaId), `${rol}: ${sql}`).toBe(
          SIN_PERMISO,
        );
    expect(await fotoConversion()).toEqual(antes);
  });

  it('nadie hereda al dueño de las funciones, y ese rol no entra ni ve nada más', async () => {
    const [rol] = await consultar(
      `SELECT rolcanlogin, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb,
              has_schema_privilege(oid, 'plataforma', 'CREATE') AS crea,
              EXISTS (SELECT 1 FROM pg_auth_members WHERE roleid = r.oid AND (set_option OR inherit_option)
                         AND member <> 10) AS alguien
         FROM pg_roles r WHERE rolname = 'gesthor_conversion'`,
      [],
    );
    expect(Object.values(rol!)).toEqual([false, false, false, false, false, false, false]);
    const miembros = await consultar(
      `SELECT rolname FROM pg_roles WHERE rolname = ANY($1) AND pg_has_role(oid, 'gesthor_conversion', 'MEMBER')`,
      [ROLES],
    );
    expect(miembros).toEqual([]);
    const permisos = await consultar(
      `SELECT c.relname AS tabla, p AS permiso FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace,
              unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        WHERE n.nspname IN ('plataforma', 'public') AND c.relkind IN ('r', 'v', 'p')
          AND has_table_privilege('gesthor_conversion', c.oid, p) ORDER BY 1, 2`,
      [],
    );
    expect(permisos).toEqual([
      { tabla: 'conversion_diaria', permiso: 'INSERT' },
      { tabla: 'conversion_diaria', permiso: 'SELECT' },
    ]);
  });

  it('solo tiene día, paso y cuenta: no hay dónde guardar a una persona', async () => {
    const columnas = await consultar<{ c: string }>(
      `SELECT column_name || ' ' || data_type AS c FROM information_schema.columns
        WHERE table_schema = 'plataforma' AND table_name = 'conversion_diaria' ORDER BY 1`,
      [],
    );
    expect(columnas.map((f) => f.c)).toEqual(['dia date', 'paso text', 'veces integer']);
  });
});

describe('las funciones', () => {
  it('leer se niega sin sesión, con el sid ajeno o con el contexto de otro', async () => {
    const cuentaB = await cuentaDe(hotelB.miembroId);
    for (const [sid, usuario, empresa] of [
      [null, op.cuentaId, hotelA.empresaId],
      [randomUUID(), op.cuentaId, hotelA.empresaId],
      [sidDe(dueno.token), cuentaB, hotelB.empresaId],
      [sidDe(dueno.token), op.cuentaId, hotelA.empresaId],
      [sidDe(op.token), '', ''],
      [sidDe(op.token), cuentaB, hotelB.empresaId],
      [sidDe(op.token), op.cuentaId, hotelB.empresaId],
    ] as const)
      expect(await probar('gesthor_app', leerSql(sid), usuario, empresa), `${sid}`).toBe(
        SIN_PERMISO,
      );
    // La misma llamada con todo en regla sí lee: los rechazos no eran por otra cosa.
    expect(
      await probar('gesthor_app', leerSql(sidDe(op.token)), op.cuentaId, hotelA.empresaId),
    ).toEqual([{ paso: 'cuenta-creada', veces: '7' }]);
    for (const dias of [null, 0, -1, 8, 2147483647])
      expect(
        await probar('gesthor_app', leerSql(sidDe(op.token), dias), op.cuentaId, hotelA.empresaId),
      ).toBe('22023');
  });

  it('gesthor_sesion, gesthor_worker y gesthor_lectura no llaman ninguna', async () => {
    for (const rol of ROLES.slice(1))
      for (const sql of [
        leerSql(sidDe(op.token)),
        `SELECT plataforma.contar_paso('${NOMBRES[0]}')`,
      ])
        expect(await probar(rol, sql, op.cuentaId, hotelA.empresaId), `${rol}: ${sql}`).toBe(
          SIN_PERMISO,
        );
  });

  it('contar no guarda un texto elegido por quien llama', async () => {
    for (const paso of [`'ana@hotel.co'`, `'armador-abierto '`, `'ARMADOR-ABIERTO'`, `''`, 'NULL'])
      expect(await probar('gesthor_app', `SELECT plataforma.contar_paso(${paso})`), paso).toMatch(
        /^23/,
      );
  });

  it('un tipo o una tabla temporal con el mismo nombre no se cuela en las funciones', async () => {
    for (const rol of ROLES)
      for (const sql of [
        'CREATE DOMAIN pg_temp.date AS pg_catalog.date',
        'CREATE TEMP TABLE conversion_diaria (dia date, paso text, veces int)',
        `CREATE FUNCTION pg_temp.now() RETURNS timestamptz LANGUAGE sql AS 'SELECT NULL::timestamptz'`,
      ])
        expect(await probar(rol, sql), `${rol}: ${sql}`).toBe(SIN_PERMISO);
  });
});
