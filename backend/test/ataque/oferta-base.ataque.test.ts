import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { cuentaDe } from './apoyo-auditoria';
import { entrarCon, type Sesion, sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import {
  dejarBorrador,
  fotoOfertas,
  operador,
  plan,
  publicar,
  quitarOperadores,
  revisionActual,
} from './apoyo-oferta';
import { usarIpsDesde } from './cliente';

/** Planes y precios (#219) para quien ya tiene SQL con un rol de la API: tablas, funciones y disparadores de 0031. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
let op: Sesion & { cuentaId: string };
let dueno: Sesion;
let publicada: number;

usarIpsDesde(215);
beforeAll(async () => {
  await quitarOperadores();
  op = await operador(hotelA.administrador);
  dueno = await entrarCon(hotelB);
  const r = await publicar(op.token, await dejarBorrador(op.token));
  publicada = r.json?.numero as number;
  expect(publicada, r.texto).toBeGreaterThan(0);
});
afterAll(quitarOperadores);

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
const deOperadora = (sql: string) => probar('gesthor_app', sql, op.cuentaId, hotelA.empresaId);
const guardarSql = (sid: string | null, revision: number, oferta: object) =>
  `SELECT plataforma.guardar_oferta(${sid === null ? 'NULL' : `'${sid}'`}, ${revision}, '${JSON.stringify(oferta)}'::jsonb) AS r`;
const publicarSql = (sid: string | null, revision: number) =>
  `SELECT plataforma.publicar_oferta(${sid === null ? 'NULL' : `'${sid}'`}, ${revision}) AS r`;

describe('escribir en las tablas', () => {
  it('ningún rol de la API cambia una oferta, ni con el contexto de la operadora', async () => {
    const antes = await fotoOfertas();
    for (const rol of ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      for (const sql of [
        'UPDATE plataforma.ofertas SET revision = 1',
        'UPDATE plataforma.oferta_planes SET precio_habitacion = 1000',
        'UPDATE plataforma.oferta_sueltos SET precio = 1000',
        'DELETE FROM plataforma.oferta_planes',
        'DELETE FROM plataforma.ofertas',
        'TRUNCATE plataforma.oferta_planes',
        `INSERT INTO plataforma.ofertas VALUES (${publicada + 1}, 9999, now(), '${op.cuentaId}')`,
        `INSERT INTO plataforma.oferta_sueltos VALUES (0, 'spa', 5000)`,
        'SELECT 1 FROM plataforma.ofertas FOR UPDATE',
        'ALTER TABLE plataforma.oferta_planes DISABLE TRIGGER ALL',
        'DROP TRIGGER oferta_inmutable ON plataforma.oferta_planes',
        'CREATE TABLE plataforma.ataque ()',
      ])
        expect(await probar(rol, sql, op.cuentaId, hotelA.empresaId), `${rol}: ${sql}`).toBe(
          SIN_PERMISO,
        );
    expect(await fotoOfertas()).toEqual(antes);
  });

  it('ni nombra operadores, ni sabe quiénes son, ni mira sus sesiones', async () => {
    const cuenta = await cuentaDe(hotelB.miembroId);
    for (const rol of ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      for (const sql of [
        `INSERT INTO plataforma.operadores VALUES ('${cuenta}')`,
        `UPDATE plataforma.operadores SET cuenta_id = '${cuenta}'`,
        'DELETE FROM plataforma.operadores',
        'SELECT * FROM plataforma.operadores',
        'SELECT id FROM plataforma.sesiones',
      ])
        expect(await probar(rol, sql, cuenta, hotelB.empresaId), `${rol}: ${sql}`).toBe(
          SIN_PERMISO,
        );
  });

  it('ningún rol de la API puede volverse el que escribe, y ese rol no entra', async () => {
    const filas = await consultar<{ rol: string; miembro: boolean }>(
      `SELECT r.rolname AS rol, pg_has_role(r.rolname, d.rolname, 'MEMBER') AS miembro
         FROM pg_roles r, pg_roles d
        WHERE r.rolname IN ('gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura')
          AND d.rolname IN ('gesthor_oferta', 'gesthor_identidad')`,
      [],
    );
    expect(filas).toHaveLength(8);
    expect(filas.filter((f) => f.miembro)).toEqual([]);
    const [oferta] = await consultar(
      `SELECT rolcanlogin, rolsuper, rolbypassrls, rolcreaterole FROM pg_roles WHERE rolname = 'gesthor_oferta'`,
      [],
    );
    expect(Object.values(oferta!)).toEqual([false, false, false, false]);
  });
});

describe('llamar las funciones con gesthor_app', () => {
  it('sin sesión de operadora, con la de otra cuenta o sin contexto: se niega', async () => {
    const revision = await revisionActual();
    const antes = await fotoOfertas();
    const cuentaB = await cuentaDe(hotelB.miembroId);
    for (const [sid, usuario, empresa] of [
      [null, '', ''],
      [null, op.cuentaId, hotelA.empresaId],
      [randomUUID(), op.cuentaId, hotelA.empresaId],
      [sidDe(dueno.token), cuentaB, hotelB.empresaId],
      [sidDe(dueno.token), op.cuentaId, hotelA.empresaId],
      [sidDe(op.token), '', ''],
      [sidDe(op.token), cuentaB, hotelB.empresaId],
      [sidDe(op.token), op.cuentaId, hotelB.empresaId],
    ] as const)
      for (const sql of [
        guardarSql(sid, revision, { planes: [], sueltos: [] }),
        publicarSql(sid, revision),
      ])
        expect(await probar('gesthor_app', sql, usuario, empresa), sql).toBe(SIN_PERMISO);
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      expect(
        await probar(rol, publicarSql(sidDe(op.token), revision), op.cuentaId, hotelA.empresaId),
      ).toBe(SIN_PERMISO);
    expect(await fotoOfertas()).toEqual(antes);
  });

  it('con la de la operadora, la base repite los topes: ni un precio absurdo ni uno que no es número', async () => {
    const revision = await revisionActual();
    const sid = sidDe(op.token);
    expect(await deOperadora(guardarSql(sid, revision, { planes: [plan()], sueltos: [] }))).toEqual(
      [{ r: revision + 1 }],
    );
    for (const precio of ['1', '-6000', '100001', 'NaN', 'Infinity', '6000.5', '1e30', null, 'x'])
      for (const oferta of [
        { planes: [plan({ precioHabitacion: precio })], sueltos: [] },
        {
          planes: [],
          sueltos: [{ modulo: 'spa', precio: precio === '100001' ? '5000001' : precio }],
        },
      ])
        expect(await deOperadora(guardarSql(sid, revision, oferta)), `${precio}`).toMatch(/^2[23]/);
    expect(await deOperadora(guardarSql(sid, revision - 1, { planes: [], sueltos: [] }))).toEqual([
      { r: null },
    ]);
  });
});

describe('lo publicado', () => {
  it('no lo cambia ni el dueño de las tablas, tampoco como réplica', async () => {
    const antes = await fotoOfertas();
    for (const sql of [
      `UPDATE plataforma.oferta_planes SET precio_habitacion = 1000 WHERE numero = ${publicada}`,
      `DELETE FROM plataforma.ofertas WHERE numero = ${publicada}`,
      `INSERT INTO plataforma.oferta_sueltos VALUES (${publicada}, 'spa', 5000)`,
      'TRUNCATE plataforma.ofertas CASCADE',
    ])
      await expect(
        consultar(`DO $x$ BEGIN SET LOCAL session_replication_role = replica; ${sql}; END $x$`, []),
        sql,
      ).rejects.toMatchObject({ code: SIN_PERMISO });
    expect(await fotoOfertas()).toEqual(antes);
  });
});
