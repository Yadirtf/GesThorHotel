import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar, correr, limpiar, sinCambios, sinFuga } from './apoyo-cambios';
import { comoRol, dia, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import { despedir, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#85): qué deja hacer la base con las fechas y las noches vendidas. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const ambas = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, DESCUADRE, CRUCE, SIN_LLAVE] = ['42501', '23514', '23P01', '23503'];
let [mio, vecino]: TipoSembrado[] = [];
let [enPie, alLado, empezada, soltada, deVecino, deAjeno] = ['', '', '', '', '', ''];

usarIpsDesde(2560);
beforeAll(async () => {
  await limpiar();
  mio = await enVenta(await como('dueno'), 4);
  vecino = await enVenta(await como('dueno', 'hotelA', playa), 1);
  const ajeno = await enVenta(await como('dueno', 'hotelB'), 1);
  const [rosa] = await recepcionistas(1);
  const [enPlaya] = await recepcionistas(1, 'hotelA', playa);
  const [enB] = await recepcionistas(1, 'hotelB');
  const vender = async (e: typeof rosa, t: TipoSembrado, i = 0) =>
    (await vendida(e!.llamar, t.tipoId, { habitacionId: t.ids[i] })).p.reservaId;
  [enPie, alLado, empezada, soltada] = [
    await vender(rosa, mio),
    await vender(rosa, mio, 1),
    await vender(rosa, mio, 2),
    await vender(rosa, mio, 3),
  ];
  await correr(empezada, -2, 2);
  sinFuga(await cancelar(rosa!.llamar, soltada), 200, 'cancelar');
  deVecino = await vender(enPlaya, vecino);
  deAjeno = await vender(enB, ajeno);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const BORRAR = 'DELETE FROM public.noches_reserva WHERE reserva_id = $1';
const FECHAS = 'UPDATE public.estadias SET entrada = $2, salida = $3 WHERE reserva_id = $1';
const HABITACION = 'UPDATE public.estadias SET habitacion_id = $2 WHERE reserva_id = $1';
const NOCHE = `INSERT INTO public.noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio) VALUES ($1, $2, $3, $4, $5)`;
type Paso = readonly [string, unknown[]];
/** Varias sentencias en una transacción que se confirma: el código de error, o 'ok'. */
const juntas = (pasos: readonly Paso[], contexto: Parameters<typeof comoRol>[0] = enCentro) =>
  comoRol(contexto, async (c) => {
    for (const [sql, valores] of pasos) await c.query(sql, valores);
    return 'ok';
  }).catch((e: { code?: string }) => e.code ?? 'sin código');

describe('noches y precios', () => {
  it('el precio no se edita y ningún otro rol toca noches ni fechas', () =>
    sinCambios(async () => {
      for (const sql of [
        'UPDATE public.noches_reserva SET precio = 1000',
        'UPDATE public.noches_reserva SET fecha = fecha + 1',
        'TRUNCATE public.noches_reserva',
        'DELETE FROM public.estadias',
        'ALTER TABLE public.noches_reserva DISABLE TRIGGER ALL',
        'ALTER TABLE public.estadias DISABLE TRIGGER estadias_con_sus_noches',
        'DROP POLICY quitar_solo_por_venir ON public.noches_reserva',
        "SET session_replication_role = 'replica'",
      ])
        expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
      const encima =
        ' ON CONFLICT (empresa_id, sede_id, reserva_id, fecha) DO UPDATE SET precio = 1000';
      expect(
        await resultadoSql(enCentro, NOCHE + encima, [empresaId, centro, enPie, dia(10), 1000]),
      ).toBe(SIN_PERMISO);
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        expect(await resultadoSql(enCentro, BORRAR, [enPie], rol), rol).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, FECHAS, [enPie, dia(10), dia(11)], rol)).toBe(
          SIN_PERMISO,
        );
      }
    }));

  it('no se borran las pasadas, las de canceladas ni las de otra sede o empresa', () =>
    sinCambios(async () => {
      expect(await resultadoSql(enCentro, `${BORRAR} AND fecha < $2`, [empezada, dia(0)])).toBe(0);
      expect(await resultadoSql(enCentro, BORRAR, [soltada])).toBe(0);
      for (const id of [deVecino, deAjeno]) expect(await resultadoSql(ambas, BORRAR, [id])).toBe(0);
      // Acortar por detrás una empezada: las fechas cambian, pero la noche dormida no se puede ir con ellas.
      expect(
        await juntas([
          [FECHAS, [empezada, dia(0), dia(2)]],
          [BORRAR + ' AND fecha < $2', [empezada, dia(0)]],
        ]),
      ).toBe(DESCUADRE);
    }));

  it('las fechas y las noches no se separan, tampoco apurando la comprobación', () =>
    sinCambios(async () => {
      const acortar: Paso = [FECHAS, [enPie, dia(10), dia(11)]];
      const quitar: Paso = [`${BORRAR} AND fecha = $2`, [enPie, dia(11)]];
      const ponerFuera: Paso = [NOCHE, [empresaId, centro, enPie, dia(20), 1000]];
      for (const pasos of [
        [acortar],
        [quitar],
        [[BORRAR, [enPie]]],
        [[FECHAS, [enPie, dia(11), dia(13)]]],
        [[FECHAS, [enPie, dia(10), dia(13)]]],
        [quitar, ponerFuera],
        [acortar, quitar, ponerFuera],
        [acortar, ['SET CONSTRAINTS ALL IMMEDIATE', []], quitar],
      ] as Paso[][])
        expect(await juntas(pasos), JSON.stringify(pasos)).toBe(DESCUADRE);
    }));

  it('ni cambiando de sede o de empresa antes de confirmar', () =>
    sinCambios(async () => {
      const quitar: Paso = [`${BORRAR} AND fecha = $2`, [enPie, dia(11)]];
      for (const [clave, valor] of [
        ['app.sedes', playa],
        ['app.sedes', ''],
        ['app.empresa_id', hotelB.empresaId],
      ]) {
        const otro: Paso = ['SELECT set_config($1, $2, true)', [clave, valor]];
        expect(await juntas([quitar, otro]), `${clave}=${valor}`).not.toBe('ok');
      }
    }));

  it('ni se agregan noches que la estadía no ocupa', () =>
    sinCambios(async () => {
      const deMas: Paso = [NOCHE, [empresaId, centro, enPie, dia(20), 1000]];
      expect(await juntas([deMas])).toBe(DESCUADRE);
      const otraSede: Paso = ["SELECT set_config('app.sedes', $1, true)", [playa]];
      expect(await juntas([deMas, otraSede])).toBe(DESCUADRE);
    }));
});

describe('lo que ya pasó', () => {
  it('no se cambia dónde durmió ni desde cuándo, y una terminada queda como fue', () =>
    sinCambios(async () => {
      expect(await resultadoSql(enCentro, HABITACION, [empezada, mio!.ids[3]])).toBe(DESCUADRE);
      expect(await resultadoSql(enCentro, FECHAS, [empezada, dia(-3), dia(2)])).toBe(DESCUADRE);
      expect(await resultadoSql(enCentro, FECHAS, [empezada, dia(-2), dia(1)])).toBe(DESCUADRE);
    }));

  it('una terminada tampoco se alarga', async () => {
    await correr(empezada, -5, -1);
    await sinCambios(async () => {
      expect(await resultadoSql(enCentro, FECHAS, [empezada, dia(-5), dia(3)])).toBe(DESCUADRE);
      expect(await resultadoSql(enCentro, HABITACION, [empezada, mio!.ids[3]])).toBe(DESCUADRE);
    });
  });
});

describe('la estadía', () => {
  it('no se mueve la de otra sede, otra empresa o una suelta, ni a una habitación ajena', () =>
    sinCambios(async () => {
      for (const id of [deVecino, deAjeno, soltada, randomUUID()]) {
        expect(await resultadoSql(ambas, HABITACION, [id, mio!.ids[3]])).toBe(0);
        expect(await resultadoSql(ambas, FECHAS, [id, dia(10), dia(12)])).toBe(0);
      }
      for (const h of [vecino!.ids[0], randomUUID()])
        expect(await resultadoSql(ambas, HABITACION, [enPie, h])).toBe(SIN_LLAVE);
      expect(await resultadoSql(enCentro, HABITACION, [enPie, mio!.ids[1]]), alLado).toBe(CRUCE);
    }));

  it('ni con fechas al revés o versiones imposibles, ni cambia de reserva', () =>
    sinCambios(async () => {
      for (const [de, a] of [
        [12, 10],
        [10, 10],
        [10, 400],
      ])
        expect(await resultadoSql(enCentro, FECHAS, [enPie, dia(de!), dia(a!)])).toBe('23514');
      expect(await resultadoSql(enCentro, 'UPDATE public.estadias SET version = 0')).toBe('23514');
      for (const c of ['reserva_id', 'sede_id', 'empresa_id', 'id'])
        expect(await resultadoSql(enCentro, `UPDATE public.estadias SET ${c} = ${c}`)).toBe(
          SIN_PERMISO,
        );
    }));
});
