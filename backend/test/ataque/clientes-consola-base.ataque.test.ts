import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  arreglo,
  contextoDe,
  enBase,
  FUNCIONES,
  llamadas,
  type Operadora,
  sid,
} from './apoyo-clientes';
import { limpiarDerechos, sembrarCortesia } from './apoyo-cortesias';
import { deDispositivo, entrarCon, marcado, type Sesion } from './apoyo-dispositivos';
import { cuentaDe } from './apoyo-auditoria';
import { consultar } from './apoyo-habitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { limpiarPines } from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Las tres funciones de 0065 para quien ya tiene SQL con un rol de la API: quién las llama y con qué. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const FUERA_DE_RANGO = '22023';
const DE_B = arreglo([hotelB.empresaId]);
let op: Operadora;
let dueno: Sesion;
let cuentaB: string;

usarIpsDesde(57_900);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await limpiarDerechos();
  await quitarOperadores();
  op = await operador(hotelA.administrador);
  dueno = await entrarCon(hotelB);
  cuentaB = await cuentaDe(hotelB.miembroId);
  await sembrarCortesia(hotelB, op.cuentaId, 20);
});
afterAll(async () => {
  await limpiarDerechos();
  await quitarOperadores();
  await limpiarPines();
});

/** Las tres llamadas, cada una en su transacción. */
const tres = (ctx: Parameters<typeof enBase>[0], sesion: string | null, hoteles = DE_B) =>
  Promise.all(llamadas(sesion, hoteles).map((sql) => enBase(ctx, (b) => b.probar(sql))));
const TODAS_NO = [SIN_PERMISO, SIN_PERMISO, SIN_PERMISO];

describe('quién las puede llamar', () => {
  it('sin la sesión de la operadora, o fuera de su contexto: nada', async () => {
    const mio = contextoDe(op);
    const deB = { usuario: cuentaB, empresa: hotelB.empresaId };
    for (const [que, sesion, ctx] of [
      ['nula', null, mio],
      ['inventada', randomUUID(), mio],
      ['de un dueño', sid(dueno), deB],
      ['de un dueño, en el contexto de la operadora', sid(dueno), mio],
      ['suya, sin contexto', sid(op), {}],
      ['suya, desde otra cuenta y empresa', sid(op), deB],
      ['suya, en otra empresa', sid(op), { ...mio, empresa: hotelB.empresaId }],
      ['suya, con otra cuenta', sid(op), { ...mio, usuario: cuentaB }],
    ] as const)
      expect(await tres(ctx, sesion), que).toEqual(TODAS_NO);
  });

  it('cerrada, vencida, de contraseña sola o en un equipo compartido: nada', async () => {
    const mala = await operador(hotelA.administrador);
    const id = sid(mala);
    expect(await tres(contextoDe(mala), id)).not.toContain(SIN_PERMISO);
    for (const [cambio, vuelta] of [
      [
        `revocada_en = now(), motivo_revocacion = 'cierre'`,
        'revocada_en = NULL, motivo_revocacion = NULL',
      ],
      [`metodo = 'pwd'`, `metodo = 'otp'`],
      [`vence_en = now() - interval '1 second'`, `vence_en = now() + interval '1 day'`],
    ]) {
      await consultar(`UPDATE plataforma.sesiones SET ${cambio} WHERE id = $1`, [id]);
      expect(await tres(contextoDe(mala), id), cambio).toEqual(TODAS_NO);
      await consultar(`UPDATE plataforma.sesiones SET ${vuelta} WHERE id = $1`, [id]);
    }
    const caja = await marcado((await entrarCon(hotelA)).token);
    const enCaja = await entrarCon(hotelA.administrador, deDispositivo(caja.cookie));
    expect(await tres(contextoDe(op), sid(enCaja))).toEqual(TODAS_NO);
  });

  it('los demás roles no las ejecutan, ni con todo lo de la operadora', async () => {
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_lectura', 'gesthor_identidad'])
      expect(await tres({ ...contextoDe(op), rol }, sid(op)), rol).toEqual(TODAS_NO);
  });

  it('un extraño no distingue un pedido malo de uno bueno: primero se mira quién es', async () => {
    const ctx = { usuario: cuentaB, empresa: hotelB.empresaId };
    const muchos = '(SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 51))';
    for (const sql of llamadas(sid(dueno), muchos, '0'))
      expect(await enBase(ctx, (b) => b.probar(sql))).toBe(SIN_PERMISO);
  });
});

describe('con qué se llaman', () => {
  it('páginas de 0, 52, negativas, enormes o nulas: rechazadas; 1 y 51, no', async () => {
    await enBase(contextoDe(op), async (b) => {
      for (const n of ['0', '52', '-1', '-2147483648', '2147483647', 'NULL'])
        expect(await b.probar(llamadas(sid(op), DE_B, n)[0]!), n).toBe(FUERA_DE_RANGO);
      expect(await b.leer(llamadas(sid(op), DE_B, '1')[0]!)).toHaveLength(1);
      expect((await b.leer(llamadas(sid(op), DE_B, '51')[0]!)).length).toBeGreaterThan(1);
    });
  });

  it('más de 50 hoteles, aunque sean el mismo, nulos o en una matriz: rechazados', async () => {
    const id = `'${hotelB.empresaId}'`;
    await enBase(contextoDe(op), async (b) => {
      for (const hoteles of [
        'NULL',
        'NULL::uuid[]',
        `array_fill(${id}::uuid, ARRAY[51])`,
        'array_fill(NULL::uuid, ARRAY[51])',
        `array_fill(${id}::uuid, ARRAY[3, 17])`,
        `array_fill(${id}::uuid, ARRAY[100000])`,
      ])
        for (const sql of llamadas(sid(op), hoteles).slice(1))
          expect(await b.probar(sql), sql).toBe(FUERA_DE_RANGO);
    });
  });

  it('nulos, repetidos, inventados, vacíos o en matriz: cada hotel una vez y nada de más', async () => {
    const id = `'${hotelB.empresaId}'`;
    await enBase(contextoDe(op), async (b) => {
      for (const [hoteles, cuantas] of [
        [`array_fill(${id}::uuid, ARRAY[50])`, 1],
        [`array_fill(${id}::uuid, ARRAY[5, 10])`, 1],
        [arreglo([null, hotelB.empresaId, null, randomUUID(), hotelB.empresaId]), 1],
        [arreglo([hotelB.sedeId, op.cuentaId, randomUUID()]), 0],
        [`'{}'::uuid[]`, 0],
        ['array_fill(NULL::uuid, ARRAY[50])', 0],
      ] as const) {
        const filas = await b.leer(llamadas(sid(op), hoteles)[2]!);
        expect(filas, hoteles).toHaveLength(cuantas);
        for (const f of filas) expect(f.empresa_id).toBe(hotelB.empresaId);
      }
    });
  });

  it('las filas no traen NIT, motivo, autor, solicitud ni dinero', async () => {
    const columnas = await consultar<{ columnas: string }>(
      `SELECT array_to_string(proargnames, ',') AS columnas FROM pg_proc
        WHERE proname = ANY($1) ORDER BY proname DESC`,
      [FUNCIONES],
    );
    expect(columnas.map((c) => c.columnas)).toEqual([
      'p_sid,p_hoteles,empresa_id,nombre,vigente_hasta',
      'p_sid,p_despues_de,p_cuantos,empresa_id,razon_social,registrado_en,sedes',
      'p_sid,p_hoteles,empresa_id,sede_id,modulo,tipo,origen,desde,vence_en,pago_ref',
    ]);
  });
});
