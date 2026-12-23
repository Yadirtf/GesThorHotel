import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { cuentaDe } from './apoyo-auditoria';
import { comoRol, resultadoSql, tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import {
  deDispositivo,
  entrarCon,
  envejecer,
  limpiarDispositivos,
  marcado,
  type Sesion,
  sidDe,
} from './apoyo-dispositivos';
import { dejar, fotoEstados } from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** El estado del día (#81) para quien ya tiene SQL con un rol de la API: RLS, columnas y la función nueva. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const FORANEA = '23503';
const enCentro = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const PONER =
  'INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado) VALUES ($1, $2, $3, $4)';
let mio: TipoSembrado;
let playa: TipoSembrado;
let ajeno: TipoSembrado;
let sesion: Sesion;
let cuenta: string;

usarIpsDesde(84);
beforeAll(async () => {
  await limpiarDispositivos();
  await restaurarHoteles();
  const [centro, enPlaya, b] = [
    await como('dueno'),
    await como('dueno', 'hotelA', hotelA.sedeSinRol),
    await como('dueno', 'hotelB'),
  ];
  mio = await tipoCon(centro, 2);
  playa = await tipoCon(enPlaya, 2);
  ajeno = await tipoCon(b, 2);
  await dejar(centro, mio.ids[0]!, 'limpia');
  await dejar(enPlaya, playa.ids[0]!, 'limpia');
  await dejar(b, ajeno.ids[0]!, 'limpia');
  const caja = await marcado((await entrarCon(hotelA)).token);
  sesion = await entrarCon(hotelA.recepcion, deDispositivo(caja.cookie));
  cuenta = await cuentaDe(hotelA.recepcion.miembroId);
});
afterAll(async () => {
  await limpiarDispositivos();
  await restaurarHoteles();
});

describe('RLS de estados_habitacion', () => {
  const VER = 'SELECT 1 FROM estados_habitacion';
  it('se lee solo lo de las sedes del contexto; sin contexto, nada', async () => {
    const dos = [hotelA.sedeId, hotelA.sedeSinRol];
    for (const [contexto, n] of [
      [{}, 0],
      [enCentro, 1],
      [{ ...enCentro, sedes: dos }, 2],
      [{ ...enCentro, activa: hotelB.sedeId, sedes: [hotelB.sedeId] }, 0],
      [{ empresaId: hotelB.empresaId, activa: hotelA.sedeId }, 0],
    ] as const)
      expect(await resultadoSql(contexto, VER), JSON.stringify(contexto)).toBe(n);
  });

  it('ni con otra sede propia a la vista se escribe en ella, y nada se borra', async () => {
    const dos = { ...enCentro, sedes: [hotelA.sedeId, hotelA.sedeSinRol] };
    const antes = await fotoEstados();
    for (const [de, sede, id] of [
      [hotelA.empresaId, hotelA.sedeSinRol, playa.ids[1]],
      [hotelB.empresaId, hotelB.sedeId, ajeno.ids[1]],
    ])
      expect(await resultadoSql(dos, PONER, [de, sede, id, 'limpia'])).toBe(SIN_PERMISO);
    // Con su sede y una habitación de otra: la llave foránea lleva empresa y sede.
    for (const id of [playa.ids[1], ajeno.ids[1], randomUUID()])
      expect(await resultadoSql(dos, PONER, [hotelA.empresaId, hotelA.sedeId, id, 'limpia'])).toBe(
        FORANEA,
      );
    const cambiar = `UPDATE estados_habitacion SET estado = 'sucia' WHERE habitacion_id = $1`;
    for (const id of [playa.ids[0], ajeno.ids[0]])
      expect(await resultadoSql(dos, cambiar, [id])).toBe(0);
    for (const sql of [
      'DELETE FROM estados_habitacion',
      'TRUNCATE estados_habitacion',
      `UPDATE estados_habitacion SET sede_id = '${hotelA.sedeSinRol}'`,
      `UPDATE estados_habitacion SET habitacion_id = '${mio.ids[1]}'`,
      'ALTER TABLE estados_habitacion DISABLE ROW LEVEL SECURITY',
    ])
      expect(await resultadoSql(dos, sql), sql).toBe(SIN_PERMISO);
    expect(
      await resultadoSql(enCentro, PONER, [hotelA.empresaId, hotelA.sedeId, mio.ids[1], 'libre']),
    ).toBe('23514');
    expect(await fotoEstados()).toEqual(antes);
  });

  it('los demás roles de la API no la leen ni la tocan', async () => {
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_auditoria', 'gesthor_lectura'])
      for (const sql of [VER, `UPDATE estados_habitacion SET estado = 'sucia'`]) {
        const r = await resultadoSql(enCentro, sql, [], rol);
        expect(r, `${rol}: ${sql}`).toBe(SIN_PERMISO);
      }
  });
});

describe('sesion_en_curso con dos argumentos', () => {
  const uso = async () =>
    (
      await consultar<{ hace: number }>(
        'SELECT extract(epoch FROM now() - activa_en)::int AS hace FROM plataforma.sesiones WHERE id = $1',
        [sidDe(sesion.token)],
      )
    )[0]!.hace;
  const llamar = (cuentaUso: string, usuario = cuenta, empresaId = hotelA.empresaId) =>
    comoRol({ empresaId }, async (c) => {
      await c.query(`SELECT set_config('app.usuario_id', $1, true)`, [usuario]);
      const sql = `SELECT * FROM plataforma.sesion_en_curso($1, ${cuentaUso})`;
      return (await c.query(sql, [sidDe(sesion.token)])).rowCount;
    });

  it('solo un «false» explícito deja de contar; vencida no revive con ninguno', async () => {
    await envejecer(sesion.token, 5);
    expect(await llamar('false')).toBe(1);
    expect(await uso()).toBeGreaterThanOrEqual(300);
    for (const valor of ['NULL', 'true']) {
      await envejecer(sesion.token, 5);
      expect(await llamar(valor)).toBe(1);
      expect(await uso(), valor).toBeLessThan(60);
    }
    await envejecer(sesion.token, 16);
    for (const valor of ['false', 'true', 'NULL']) expect(await llamar(valor), valor).toBe(0);
    expect(await uso()).toBeGreaterThanOrEqual(960);
    await envejecer(sesion.token, 5);
  });

  it('con la cuenta o la empresa de otro: ninguna fila ni uso anotado', async () => {
    await envejecer(sesion.token, 5);
    const otra = await cuentaDe(hotelB.miembroId);
    expect(await llamar('true', otra)).toBe(0);
    expect(await llamar('true', cuenta, hotelB.empresaId)).toBe(0);
    expect(await llamar('true', otra, hotelB.empresaId)).toBe(0);
    expect(await uso()).toBeGreaterThanOrEqual(300);
  });

  it('solo la ejecuta gesthor_app, y nadie quedó como dueño de la identidad', async () => {
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_lectura']) {
      const conexion = conectarComoApp(rol);
      const sql = 'SELECT * FROM plataforma.sesion_en_curso(gen_random_uuid(), false)';
      await expect(conexion.pool.query(sql), rol).rejects.toMatchObject({ code: SIN_PERMISO });
      await conexion.pool.end();
    }
    const [f] = await consultar<{ dueno: string; config: string[]; publica: boolean }>(
      `SELECT proowner::regrole::text AS dueno, proconfig AS config,
              EXISTS (SELECT 1 FROM aclexplode(proacl) WHERE grantee = 0) AS publica
         FROM pg_proc WHERE oid = 'plataforma.sesion_en_curso(uuid, boolean)'::regprocedure`,
      [],
    );
    expect(f).toEqual({
      dueno: 'gesthor_identidad',
      config: ['search_path=pg_catalog'],
      publica: false,
    });
  });
});
