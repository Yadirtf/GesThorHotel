import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Contexto, enBase, sid } from './apoyo-clientes';
import { consultar } from './apoyo-habitaciones';
import { quitarOperadores } from './apoyo-oferta';
import { bitacora, conRegalo, duena, type Duena, limpiar, operadora } from './apoyo-retirar';
import { sedeExtra } from './apoyo-hotel-nuevo';
import { usarIpsDesde } from './cliente';

/** La ficha y retirar (#112) para quien ya tiene SQL con un rol de la API: 0066 y 0067. */
const SIN_PERMISO = '42501';
const NO_CUMPLE = '23514';
let op: Duena;
let victima: Duena;

usarIpsDesde(59_904);
beforeAll(async () => {
  await quitarOperadores();
  [op, victima] = [await operadora(), await duena()];
  await conRegalo(victima.hotel, op.cuentaId);
});
afterAll(async () => {
  await limpiar();
});

const propio = (d: Duena): Contexto => ({ usuario: d.cuentaId, empresa: d.hotel.empresaId });
const fichaSql = (sesion: string | null, hotel: string | null) =>
  `SELECT plataforma.hotel_para_operador(${sesion ? `'${sesion}'` : 'NULL'}, ${hotel ? `'${hotel}'` : 'NULL'}) AS id`;

describe('hotel_para_operador', () => {
  it('sin su sesión, en otro contexto o con otra cuenta: el mismo rechazo, exista o no el hotel', async () => {
    const mio = propio(op);
    for (const [que, sesion, ctx] of [
      ['nula', null, mio],
      ['inventada', randomUUID(), mio],
      ['de la dueña', sid(victima), propio(victima)],
      ['de la dueña, en el contexto de la operadora', sid(victima), mio],
      ['suya, sin contexto', sid(op), {}],
      ['suya, desde la víctima', sid(op), propio(victima)],
      ['suya, en otra empresa', sid(op), { ...mio, empresa: victima.hotel.empresaId }],
      ['suya, con otra cuenta', sid(op), { ...mio, usuario: victima.cuentaId }],
    ] as const)
      for (const hotel of [victima.hotel.empresaId, randomUUID(), null])
        expect(await enBase(ctx, (b) => b.probar(fichaSql(sesion, hotel))), que).toBe(SIN_PERMISO);
  });

  it('con la suya: solo hoteles, y deja el contexto como estaba', async () => {
    await enBase(propio(op), async (b) => {
      const { empresaId, sedeId } = victima.hotel;
      expect(await b.leer(fichaSql(sid(op), empresaId))).toEqual([{ id: empresaId }]);
      for (const nada of [randomUUID(), null, sedeId, victima.cuentaId])
        expect(await b.leer(fichaSql(sid(op), nada))).toEqual([{ id: null }]);
      expect(await b.leer(`SELECT current_setting('app.empresa_id') AS e`)).toEqual([
        { e: op.hotel.empresaId },
      ]);
    });
  });

  it('los demás roles no la llaman, y nadie la cambia ni se vuelve su dueño', async () => {
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_lectura', 'gesthor_identidad'])
      expect(
        await enBase({ ...propio(op), rol }, (b) =>
          b.probar(fichaSql(sid(op), victima.hotel.empresaId)),
        ),
        rol,
      ).toBe(SIN_PERMISO);
    for (const rol of ['gesthor_app', 'gesthor_sesion', 'gesthor_worker'])
      for (const sql of [
        'ALTER FUNCTION plataforma.hotel_para_operador(uuid, uuid) RESET search_path',
        'ALTER TABLE movimientos_derecho DROP CONSTRAINT movimientos_derecho_pago',
        'ALTER TABLE movimientos_derecho DISABLE TRIGGER exigir_operador',
        'SET LOCAL session_replication_role = replica',
      ])
        expect(await enBase({ ...propio(op), rol }, (b) => b.probar(sql)), sql).toBe(SIN_PERMISO);
  });

  it('sin tablas ni funciones que la tapen: search_path fijo y nada temporal', async () => {
    await enBase(propio(victima), async (b) => {
      for (const sql of [
        `CREATE TEMP TABLE operadores AS SELECT '${victima.cuentaId}'::uuid AS cuenta_id`,
        `CREATE FUNCTION public.operador_vigente(uuid) RETURNS boolean LANGUAGE sql AS 'SELECT true'`,
      ])
        expect(await b.probar(sql), sql).toBe(SIN_PERMISO);
      await b.leer('SET LOCAL search_path = public, pg_temp, plataforma');
      expect(await b.probar(fichaSql(sid(victima), victima.hotel.empresaId))).toBe(SIN_PERMISO);
    });
    const [f] = await consultar(
      `SELECT proconfig, prosecdef, pg_get_userbyid(proowner) AS duena,
              has_function_privilege('public', oid, 'EXECUTE') AS publica
         FROM pg_proc WHERE proname = 'hotel_para_operador'`,
      [],
    );
    expect(f).toEqual({
      proconfig: ['search_path=pg_catalog'],
      prosecdef: true,
      duena: 'gesthor_consola',
      publica: false,
    });
  });

  it('nadie quedó de miembro de los roles dueños después de migrar', async () => {
    const miembros = await consultar(
      `SELECT 1 FROM pg_auth_members WHERE roleid IN ('gesthor_consola'::regrole, 'gesthor_identidad'::regrole)
        AND member::regrole::text LIKE 'gesthor\\_%'`,
      [],
    );
    expect(miembros).toEqual([]);
  });
});

describe('un corte escrito a mano', () => {
  const corte = (cambios: Record<string, string> = {}) => {
    const fila: Record<string, string> = {
      empresa_id: `'${victima.hotel.empresaId}'`,
      sede_id: `'${victima.hotel.sedeId}'`,
      modulo: `'servicios'`,
      tipo: `'revocar'`,
      origen: `'regalo'`,
      desde: 'now()',
      motivo: `'a mano'`,
      ...cambios,
    };
    return `INSERT INTO public.movimientos_derecho (${Object.keys(fila).join(', ')}) VALUES (${Object.values(fila).join(', ')})`;
  };
  const probar = (sql: string, usuario = victima.cuentaId, sede = victima.hotel.sedeId) =>
    enBase({ ...propio(victima), usuario, sedes: sede }, async (b) => {
      await b.leer(`SELECT set_config('app.sede_id', '${sede}', true)`);
      return b.probar(sql);
    });

  it('control: a nombre de una operadora la base lo admite', async () => {
    for (const origen of [`'regalo'`, `'prueba'`])
      expect(await probar(corte({ origen }), op.cuentaId)).toEqual([]);
  });

  it('del hotel, de un desconocido, de nadie o diciendo ser la operadora: rechazado', async () => {
    const antes = await bitacora(victima.hotel);
    for (const origen of [`'regalo'`, `'prueba'`])
      for (const usuario of [
        victima.cuentaId,
        randomUUID(),
        '00000000-0000-0000-0000-000000000000',
      ])
        expect(await probar(corte({ origen }), usuario), `${origen} ${usuario}`).toBe(SIN_PERMISO);
    expect(await probar(corte(), '')).toBe('23502');
    expect(await probar(corte({ actor_id: `'${op.cuentaId}'` }))).toBe(SIN_PERMISO);
    expect(await probar(`${corte()} ON CONFLICT DO NOTHING`)).toBe(SIN_PERMISO);
    expect(await probar(`WITH x AS (${corte()} RETURNING 1) SELECT * FROM x`)).toBe(SIN_PERMISO);
    expect(await bitacora(victima.hotel)).toEqual(antes);
  });

  it('de lo pagado sin su pago, o de un regalo con pago: no pasa ni con la operadora', async () => {
    for (const usuario of [op.cuentaId, victima.cuentaId])
      for (const [cambios, codigo] of [
        [{ origen: `'suscripcion'` }, NO_CUMPLE],
        [{ origen: `'suscripcion'`, pago_ref: `''` }, NO_CUMPLE],
        [{ origen: `'suscripcion'`, pago_ref: `'  '` }, NO_CUMPLE],
        [{ pago_ref: `'x'` }, NO_CUMPLE],
        [{ origen: `'prueba'`, pago_ref: `'x'` }, NO_CUMPLE],
        [{ solicitud_id: 'gen_random_uuid()' }, NO_CUMPLE],
        [{ vence_en: `now() + interval '1 day'` }, NO_CUMPLE],
        [{ motivo: 'NULL' }, NO_CUMPLE],
        [{ motivo: `'   '` }, NO_CUMPLE],
      ] as const)
        expect(await probar(corte(cambios), usuario), JSON.stringify(cambios)).toBe(codigo);
  });

  it('la operadora tampoco corta en otra sede u otro hotel que no sean los del contexto', async () => {
    const hermana = await sedeExtra(victima.hotel.empresaId);
    const ajenas: Record<string, string>[] = [
      { sede_id: `'${hermana}'` },
      { empresa_id: `'${op.hotel.empresaId}'`, sede_id: `'${op.hotel.sedeId}'` },
    ];
    for (const cambios of ajenas)
      expect(await probar(corte(cambios), op.cuentaId)).toBe(SIN_PERMISO);
  });

  it('el disparador y el CHECK quedaron validados y encendidos', async () => {
    expect(
      await consultar(
        `SELECT tgenabled, pg_get_triggerdef(oid) LIKE '%WHEN ((new.pago_ref IS NULL))%' AS sin_pago
           FROM pg_trigger WHERE tgname = 'exigir_operador' AND tgrelid = 'movimientos_derecho'::regclass`,
        [],
      ),
    ).toEqual([{ tgenabled: 'O', sin_pago: true }]);
    expect(
      await consultar(
        `SELECT convalidated FROM pg_constraint WHERE conname = 'movimientos_derecho_pago'`,
        [],
      ),
    ).toEqual([{ convalidated: true }]);
  });
});
