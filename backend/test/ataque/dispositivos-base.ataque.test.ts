import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { cuentaDe } from './apoyo-auditoria';
import {
  entrarCon,
  fotoDispositivos,
  limpiarDispositivos,
  type Marcado,
  marcado,
  type Sesion,
  sidDe,
  yo,
} from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Dispositivos compartidos (#203) para quien ya tiene SQL con un rol de la API: funciones definer y tablas. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const huella = "sha256('ataque'::bytea)";
let duenoA: Sesion;
let duenoB: Sesion;
let recepcion: Sesion;
let centro: Marcado;
let ajeno: Marcado;
let cuentas: { duenoA: string; admin: string; recepcion: string };

usarIpsDesde(66);
beforeAll(async () => {
  await limpiarDispositivos();
  await restaurarHoteles();
  duenoA = await entrarCon(hotelA);
  duenoB = await entrarCon(hotelB);
  recepcion = await entrarCon(hotelA.recepcion);
  centro = await marcado(duenoA.token);
  ajeno = await marcado(duenoB.token, hotelB.sedeId);
  cuentas = {
    duenoA: await cuentaDe(hotelA.miembroId),
    admin: await cuentaDe(hotelA.administrador.miembroId),
    recepcion: await cuentaDe(hotelA.recepcion.miembroId),
  };
});
afterAll(limpiarDispositivos);

/** Como el rol y el contexto que elija el atacante, siempre deshecho: las filas, o el código del rechazo. */
async function probar(
  rol: string,
  consulta: string,
  usuario = '',
  empresa = '',
): Promise<Record<string, unknown>[] | string> {
  const conexion = conectarComoApp(rol);
  const cliente = await conexion.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      `SELECT set_config('app.usuario_id', $1, true), set_config('app.empresa_id', $2, true)`,
      [usuario, empresa],
    );
    return (await cliente.query<Record<string, unknown>>(consulta)).rows;
  } catch (error) {
    return (error as { code?: string }).code ?? 'sin código';
  } finally {
    await cliente.query('ROLLBACK');
    cliente.release();
    await conexion.pool.end();
  }
}
const inscribir = (sede: string, sid: string, anterior = 'NULL') =>
  `SELECT resultado FROM plataforma.inscribir_dispositivo('${sede}', 'Pirata', ${huella}, ${anterior}, '${sid}')`;

describe('roles de la base', () => {
  it('cada función nueva solo la ejecuta quien debe, y ninguna queda para PUBLIC', async () => {
    const filas = await consultar<{ f: string; roles: string[] }>(
      `SELECT p.proname AS f, array_agg(r.rolname::text ORDER BY r.rolname) FILTER (WHERE r.rolname IS NOT NULL) AS roles
         FROM pg_proc p
         LEFT JOIN pg_roles r ON r.rolname = ANY($1) AND has_function_privilege(r.oid, p.oid, 'EXECUTE')
        WHERE p.pronamespace = 'plataforma'::regnamespace AND p.proname = ANY($2) GROUP BY 1 ORDER BY 1`,
      [
        ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura', 'gesthor_auditoria'],
        [
          'administra_sede',
          'apagar_dispositivo',
          'atar_sesion',
          'dispositivos_de_sede',
          'inscribir_dispositivo',
          'revocar_dispositivo',
          'rotar_sesion',
          'sesion_en_curso',
          'sesion_vigente',
        ],
      ],
    );
    expect(Object.fromEntries(filas.map((x) => [x.f, x.roles]))).toEqual({
      administra_sede: null,
      apagar_dispositivo: null,
      atar_sesion: ['gesthor_sesion'],
      dispositivos_de_sede: ['gesthor_sesion'],
      inscribir_dispositivo: ['gesthor_sesion'],
      revocar_dispositivo: ['gesthor_sesion'],
      rotar_sesion: ['gesthor_sesion'],
      // Dos: la de siempre y la que puede no contar el uso (#81).
      sesion_en_curso: ['gesthor_app', 'gesthor_app', 'gesthor_app'],
      sesion_vigente: ['gesthor_app'],
    });
  });

  it('nadie lee ni toca la tabla ni las columnas nuevas, ni toma el rol dueño', async () => {
    for (const rol of ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      for (const sql of [
        'SELECT * FROM plataforma.dispositivos',
        'SELECT hash_token FROM plataforma.dispositivos',
        'DELETE FROM plataforma.dispositivos',
        `UPDATE plataforma.dispositivos SET vence_en = now() + interval '1 day'`,
        'UPDATE plataforma.sesiones SET dispositivo_id = NULL, activa_en = NULL',
        'UPDATE plataforma.sesiones SET activa_en = now()',
        'ALTER TABLE plataforma.sesiones DROP CONSTRAINT sesiones_dispositivo_con_actividad',
        'CREATE FUNCTION plataforma.pirata() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$',
      ])
        expect(await probar(rol, sql, cuentas.duenoA, hotelA.empresaId), `${rol}: ${sql}`).toBe(
          SIN_PERMISO,
        );
    const creadores = await consultar(
      "SELECT 1 WHERE has_schema_privilege('gesthor_identidad', 'plataforma', 'CREATE')",
      [],
    );
    expect(creadores).toEqual([]);
  });

  it('la API de negocio (gesthor_app) no marca, ata, lista ni quita', async () => {
    const sid = sidDe(duenoA.token);
    for (const sql of [
      inscribir(hotelA.sedeId, sid),
      `SELECT plataforma.atar_sesion('${sid}', ${huella})`,
      `SELECT * FROM plataforma.dispositivos_de_sede('${hotelA.sedeId}', NULL)`,
      `SELECT plataforma.revocar_dispositivo('${hotelA.sedeId}', '${centro.id}', '${sid}')`,
      `SELECT plataforma.apagar_dispositivo('${centro.id}', '${sid}')`,
      `SELECT plataforma.administra_sede('${hotelA.sedeId}')`,
    ])
      expect(await probar('gesthor_app', sql, cuentas.duenoA, hotelA.empresaId), sql).toBe(
        SIN_PERMISO,
      );
  });
});

describe('las funciones con un contexto torcido', () => {
  it('sin contexto, de recepción, de otra sede o de otra empresa: la base relee el permiso', async () => {
    const antes = await fotoDispositivos();
    const casos = [
      ['', '', hotelA.sedeId, centro.id],
      [cuentas.recepcion, hotelA.empresaId, hotelA.sedeId, centro.id],
      [cuentas.admin, hotelA.empresaId, hotelA.sedeSinRol, centro.id],
      [cuentas.duenoA, hotelA.empresaId, hotelB.sedeId, ajeno.id],
      [cuentas.duenoA, hotelB.empresaId, hotelB.sedeId, ajeno.id],
      [randomUUID(), hotelA.empresaId, hotelA.sedeId, centro.id],
    ] as const;
    for (const [usuario, empresa, sede, id] of casos) {
      const sid = sidDe(duenoA.token);
      const en = (sql: string) => probar('gesthor_sesion', sql, usuario, empresa);
      const muestra = `${usuario} ${empresa} ${sede}`;
      expect(await en(inscribir(sede, sid)), muestra).toEqual([{ resultado: 'sin-permiso' }]);
      expect(
        await en(`SELECT * FROM plataforma.dispositivos_de_sede('${sede}', NULL)`),
        muestra,
      ).toEqual([]);
      const quitar = `SELECT plataforma.revocar_dispositivo('${sede}', '${id}', NULL) AS hecho`;
      expect(await en(quitar), muestra).toEqual([{ hecho: false }]);
    }
    expect(await fotoDispositivos()).toEqual(antes);
  });

  it('sesion_en_curso con la sesión de otro o sin contexto: ninguna fila y no anota uso', async () => {
    const sid = sidDe(duenoA.token);
    const sql = `SELECT * FROM plataforma.sesion_en_curso('${sid}')`;
    for (const [usuario, empresa] of [
      ['', ''],
      [cuentas.recepcion, hotelA.empresaId],
      [cuentas.duenoA, hotelB.empresaId],
    ] as const)
      expect(await probar('gesthor_app', sql, usuario, empresa)).toEqual([]);
    expect(await probar('gesthor_app', sql, cuentas.duenoA, hotelA.empresaId)).toMatchObject([
      { dispositivo: centro.nombre },
    ]);
  });

  it('una sesión de PIN sin dispositivo, o media atadura, no caben en la tabla', async () => {
    const sid = sidDe(recepcion.token);
    for (const cambio of [
      "metodo = 'pin'",
      'activa_en = now()',
      `dispositivo_id = '${centro.id}'`,
    ]) {
      const r = consultar(`UPDATE plataforma.sesiones SET ${cambio} WHERE id = $1`, [sid]);
      await expect(r, cambio).rejects.toMatchObject({ code: '23514' });
    }
    expect((await yo(recepcion.token)).estado).toBe(200);
  });
});
