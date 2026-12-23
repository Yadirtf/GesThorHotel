import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { comoRol, resultadoSql, tipoCon } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import { asignarEnBase, AYER, fotoReparto, HOY, inventado, persona } from './apoyo-reparto';
import { despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** El reparto (#89) para quien ya tiene SQL con un rol de la API: RLS, columnas, la hora de marcar y el año de datos. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const FORANEA = '23503';
const enCentro = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const conLasDos = { ...enCentro, sedes: [hotelA.sedeId, hotelA.sedeSinRol] };
const PONER = `INSERT INTO asignaciones_limpieza (empresa_id, sede_id, fecha, habitacion_id, miembro_id)
               VALUES ($1, $2, $3, $4, $5)`;
let mias: readonly string[];
let enPlaya: readonly string[];
let ajenas: readonly string[];
let rosa: Empleado;
let deB: Empleado;

usarIpsDesde(232);
beforeAll(async () => {
  await restaurarHoteles();
  mias = (await tipoCon(await como('dueno'), 3)).ids;
  enPlaya = (await tipoCon(await como('dueno', 'hotelA', hotelA.sedeSinRol), 2)).ids;
  ajenas = (await tipoCon(await como('dueno', 'hotelB'), 2)).ids;
  rosa = await persona('camarera');
  deB = await persona('camarera', 'hotelB');
  await asignarEnBase(mias[0]!, rosa.miembroId);
  await asignarEnBase(enPlaya[0]!, rosa.miembroId);
  await asignarEnBase(ajenas[0]!, deB.miembroId);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('RLS de asignaciones_limpieza', () => {
  const VER = 'SELECT 1 FROM asignaciones_limpieza';
  it('se lee solo lo de las sedes del contexto; sin contexto, nada', async () => {
    for (const [contexto, n] of [
      [{}, 0],
      [enCentro, 1],
      [conLasDos, 2],
      [{ ...enCentro, activa: hotelB.sedeId }, 0],
      [{ empresaId: hotelB.empresaId, activa: hotelA.sedeId }, 0],
    ] as const)
      expect(await resultadoSql(contexto, VER), JSON.stringify(contexto)).toBe(n);
  });

  it('ni insertar, ni cambiar, ni borrar lo de otra sede u otro hotel', async () => {
    const antes = await fotoReparto();
    const poner = (e: string, s: string, h: string, m: string) =>
      resultadoSql(conLasDos, PONER, [e, s, HOY, h, m]);
    const [A, B] = [hotelA.empresaId, hotelB.empresaId];
    expect(await poner(A, hotelA.sedeSinRol, enPlaya[1]!, rosa.miembroId)).toBe(SIN_PERMISO);
    expect(await poner(B, hotelB.sedeId, ajenas[1]!, deB.miembroId)).toBe(SIN_PERMISO);
    // Con su sede, pero la habitación o la persona de otra parte: las llaves llevan empresa y sede.
    for (const [h, m] of [
      [enPlaya[1], rosa.miembroId],
      [ajenas[1], rosa.miembroId],
      [mias[1], deB.miembroId],
      [mias[1], inventado()],
    ])
      expect(await poner(A, hotelA.sedeId, h!, m!)).toBe(FORANEA);
    const quitar = 'UPDATE asignaciones_limpieza SET miembro_id = NULL WHERE habitacion_id = $1';
    for (const id of [enPlaya[0], ajenas[0]])
      expect(await resultadoSql(conLasDos, quitar, [id])).toBe(0);
    for (const sql of [
      'DELETE FROM asignaciones_limpieza',
      'TRUNCATE asignaciones_limpieza',
      `UPDATE asignaciones_limpieza SET fecha = '${AYER}'`,
      `UPDATE asignaciones_limpieza SET sede_id = '${hotelA.sedeSinRol}'`,
      `UPDATE asignaciones_limpieza SET habitacion_id = '${mias[1]}'`,
      'ALTER TABLE asignaciones_limpieza DISABLE ROW LEVEL SECURITY',
      'DROP POLICY aislamiento ON asignaciones_limpieza',
    ])
      expect(await resultadoSql(conLasDos, sql), sql).toBe(SIN_PERMISO);
    expect(await fotoReparto()).toEqual(antes);
  });

  it('los demás roles de la API no la leen ni la tocan', async () => {
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_auditoria', 'gesthor_lectura'])
      for (const sql of [VER, 'UPDATE asignaciones_limpieza SET miembro_id = NULL'])
        expect(await resultadoSql(enCentro, sql, [], rol), `${rol}: ${sql}`).toBe(SIN_PERMISO);
  });
});

describe('la hora en que se marcó la pone la base', () => {
  it('no se puede escribir, y al cambiar el estado siempre es la de ahora', async () => {
    for (const sql of [
      "UPDATE estados_habitacion SET marcada_en = '2020-01-01'",
      `INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado, marcada_en)
       VALUES ('${hotelA.empresaId}', '${hotelA.sedeId}', '${mias[2]}', 'limpia', '2020-01-01')`,
      'ALTER TABLE estados_habitacion DISABLE TRIGGER ALL',
      'SELECT public.anotar_cuando_se_marco()',
    ])
      expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
    const poner = `INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado)
                   VALUES ($1, $2, $3, 'limpia')`;
    const llave = [hotelA.empresaId, hotelA.sedeId, mias[2]];
    expect(await resultadoSql(enCentro, poner, llave)).toBe(1);
    const [fila] = await consultar<{ reciente: boolean }>(
      `SELECT marcada_en > now() - interval '1 minute' AS reciente FROM estados_habitacion
        WHERE habitacion_id = $1`,
      [mias[2]],
    );
    expect(fila?.reciente).toBe(true);
  });
});

/** 200 habitaciones por 365 días, dentro de una transacción que se deshace. */
it('con un año de repartos la consulta del día usa la llave y no lee los demás días', async () => {
  const admin = conectarBasePrueba();
  const c = await admin.pool.connect();
  try {
    await c.query('BEGIN');
    const llave = [hotelA.empresaId, hotelA.sedeId];
    await c.query(
      `INSERT INTO habitaciones (empresa_id, sede_id, id, numero, tipo_id)
       SELECT $1, $2, gen_random_uuid(), 'AN' || g, (SELECT tipo_id FROM habitaciones WHERE id = $3)
         FROM generate_series(1, 200) g`,
      [...llave, mias[0]],
    );
    await c.query(
      `INSERT INTO asignaciones_limpieza SELECT $1, $2, $3::date - d, h.id, NULL
         FROM habitaciones h, generate_series(1, 365) d WHERE h.numero LIKE 'AN%' AND h.empresa_id = $1`,
      [...llave, HOY],
    );
    await c.query('ANALYZE asignaciones_limpieza');
    await c.query('SET LOCAL ROLE gesthor_app');
    await c.query(
      `SELECT set_config('app.empresa_id', $1, true), set_config('app.sede_id', $2, true),
              set_config('app.sedes', $2, true)`,
      llave,
    );
    const { rows } = await c.query<{ 'QUERY PLAN': [{ Plan: object; 'Execution Time': number }] }>(
      `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT habitacion_id, miembro_id
         FROM asignaciones_limpieza WHERE empresa_id = public.app_empresa_id()
          AND sede_id = public.app_sede_id() AND fecha = '${AYER}'`,
    );
    const [{ Plan: plan, 'Execution Time': ms }] = rows[0]!['QUERY PLAN'];
    const texto = JSON.stringify(plan);
    expect(texto).toContain('asignaciones_limpieza_pkey');
    expect(texto).not.toContain('Seq Scan');
    expect((plan as { 'Actual Rows': number })['Actual Rows']).toBe(200);
    expect((plan as { 'Shared Hit Blocks': number })['Shared Hit Blocks']).toBeLessThan(250);
    expect(ms).toBeLessThan(50);
    // Eliminar una habitación recorre sus repartos: debe seguir siendo cosa de milisegundos.
    await c.query('RESET ROLE');
    const inicio = performance.now();
    await c.query("DELETE FROM habitaciones WHERE numero = 'AN7' AND empresa_id = $1", [llave[0]]);
    const tardo = performance.now() - inicio;
    expect(tardo).toBeLessThan(200);
  } finally {
    await c.query('ROLLBACK');
    c.release();
    await admin.pool.end();
  }
});

it('eliminar una habitación se lleva sus repartos sin que la API pueda borrarlos', async () => {
  const llamar = await como('dueno');
  const id = (await tipoCon(llamar, 1)).ids[0]!;
  await asignarEnBase(id, rosa.miembroId);
  expect((await llamar('DELETE', `/api/v1/habitaciones/${id}`)).estado).toBe(204);
  const n = await comoRol(enCentro, async (c) =>
    c.query('SELECT 1 FROM asignaciones_limpieza WHERE habitacion_id = $1', [id]),
  );
  expect(n.rowCount).toBe(0);
});
