import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar } from './apoyo-cambios';
import { comoRol, dia, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import { limpiarHuespedes, ponerContacto, sembrarFicha } from './apoyo-huespedes';
import {
  alojada,
  deshacer,
  entraHoy,
  limpiarLlegadas,
  limpiasEnVenta,
  sinFuga,
  sinLlegar,
} from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#98): qué deja hacer la base con las llegadas. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const ambas = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, SOLO_ALARGA, SIN_LLAVE, REPETIDA] = ['42501', '23514', '23503', '23505'];
let t: TipoSembrado;
let [dentro, porLlegar, cancelada, enPlaya, enB] = ['', '', '', '', ''];
let [deDentro, suelta, dePlaya, deB] = ['', '', '', ''];
let [propio, ajeno] = ['', ''];

usarIpsDesde(30464);
beforeAll(async () => {
  await limpiarLlegadas();
  await limpiarHuespedes();
  t = await limpiasEnVenta(await como('dueno'), 5);
  const enOtra = await limpiasEnVenta(await como('dueno', 'hotelA', playa), 1);
  const enOtro = await limpiasEnVenta(await como('dueno', 'hotelB'), 1);
  const [rosa] = (await recepcionistas(1)) as [Empleado];
  const [luz] = (await recepcionistas(1, 'hotelA', playa)) as [Empleado];
  const [leo] = (await recepcionistas(1, 'hotelB')) as [Empleado];
  dentro = await entraHoy(rosa.llamar, t.tipoId, t.ids[0]!);
  porLlegar = await entraHoy(rosa.llamar, t.tipoId, t.ids[1]!);
  cancelada = await entraHoy(rosa.llamar, t.tipoId, t.ids[2]!);
  enPlaya = await entraHoy(luz.llamar, enOtra.tipoId, enOtra.ids[0]!);
  enB = await entraHoy(leo.llamar, enOtro.tipoId, enOtro.ids[0]!);
  suelta = await alojada(rosa.llamar, dentro);
  sinFuga(await deshacer(rosa.llamar, dentro, suelta), 200, 'deshacer');
  deDentro = await alojada(rosa.llamar, dentro, { versionVista: 3 });
  dePlaya = await alojada(luz.llamar, enPlaya);
  deB = await alojada(leo.llamar, enB);
  sinFuga(await cancelar(rosa.llamar, cancelada), 200, 'cancelar');
  propio = (await sembrarFicha('hotelA', await ponerContacto('hotelA'))).huespedId;
  ajeno = (await sembrarFicha('hotelB', await ponerContacto('hotelB'))).huespedId;
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
  await limpiarHuespedes();
});

const COLUMNAS = 'empresa_id, sede_id, id, reserva_id, huesped_id, primera_noche';
const ANOTAR = `INSERT INTO public.llegadas (${COLUMNAS}) VALUES ($1, $2, $3, $4, $5, $6)`;
const COMPLETAR = 'UPDATE public.llegadas SET huesped_id = $2 WHERE id = $1';
const SENALAR = 'UPDATE public.estadias SET llegada_id = $2 WHERE reserva_id = $1';
const una = (cambios: { e?: string; s?: string; id?: string; r?: string; h?: string | null }) => {
  const { e = empresaId, s = centro, id = randomUUID(), r = porLlegar, h = null } = cambios;
  return [e, s, id, r, h, dia(0)];
};

describe('las llegadas', () => {
  it('no se borran ni se reescriben, y la hora no se elige', () =>
    sinLlegar(async () => {
      for (const sql of [
        'DELETE FROM public.llegadas',
        'TRUNCATE public.llegadas CASCADE',
        ...['registrada_en = now()', 'primera_noche = primera_noche', 'reserva_id = reserva_id']
          .concat('id = id', 'sede_id = sede_id', 'empresa_id = empresa_id')
          .map((c) => `UPDATE public.llegadas SET ${c}`),
        'INSERT INTO public.llegadas (registrada_en) VALUES (now())',
        'DROP POLICY completar_una_vez ON public.llegadas',
        'ALTER TABLE public.llegadas DISABLE ROW LEVEL SECURITY',
        'ALTER TABLE public.estadias DISABLE TRIGGER estadia_con_llegada',
        'DROP TRIGGER estadia_con_llegada ON public.estadias',
      ])
        expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
      expect(
        await resultadoSql(
          enCentro,
          `${ANOTAR} ON CONFLICT (empresa_id, id) DO UPDATE SET primera_noche = '2020-01-01'`,
          una({ id: deDentro }),
        ),
      ).toBe(SIN_PERMISO);
      expect(await resultadoSql(enCentro, ANOTAR, una({ id: deDentro }))).toBe(REPETIDA);
    }));

  it('los demás roles ni las leen ni las tocan', () =>
    sinLlegar(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_sesion', 'gesthor_lectura'])
        for (const [sql, valores] of [
          [ANOTAR, una({})],
          [COMPLETAR, [deDentro, propio]],
          [SENALAR, [dentro, null]],
        ] as const)
          expect(await resultadoSql(enCentro, sql, [...valores], rol), rol).toBe(SIN_PERMISO);
    }));

  it('sin contexto no hay ninguna, y con el suyo solo las de sus sedes', async () => {
    const leidas = (contexto: Parameters<typeof comoRol>[0]) =>
      comoRol(contexto, async (c) =>
        (await c.query<{ id: string }>('SELECT id FROM public.llegadas')).rows.map((f) => f.id),
      );
    expect(await leidas({})).toEqual([]);
    expect(await leidas({ empresaId })).toEqual([]);
    expect((await leidas(enCentro)).sort()).toEqual([deDentro, suelta].sort());
    expect((await leidas(ambas)).sort()).toEqual([deDentro, suelta, dePlaya].sort());
    expect(await leidas({ empresaId, activa: hotelB.sedeId })).toEqual([]);
    expect(await leidas({ empresaId: hotelB.empresaId, activa: centro })).toEqual([]);
  });

  it('no se anota en otra sede, en otro hotel, para una reserva ajena ni con un huésped de otro', () =>
    sinLlegar(async () => {
      for (const fila of [
        una({ s: playa, r: enPlaya }),
        una({ e: hotelB.empresaId, s: hotelB.sedeId, r: enB }),
        una({ s: hotelB.sedeId, r: enB }),
      ])
        expect(await resultadoSql(ambas, ANOTAR, fila), String(fila)).toBe(SIN_PERMISO);
      for (const fila of [
        una({ r: enPlaya }),
        una({ r: enB }),
        una({ r: randomUUID() }),
        una({ h: ajeno }),
        una({ h: randomUUID() }),
      ])
        expect(await resultadoSql(ambas, ANOTAR, fila), String(fila)).toBe(SIN_LLAVE);
    }));

  it('completar: una vez, con uno del hotel y solo las de la sede activa', async () => {
    await sinLlegar(async () => {
      expect(await resultadoSql(ambas, COMPLETAR, [dePlaya, propio])).toBe(0);
      expect(await resultadoSql(ambas, COMPLETAR, [deB, propio])).toBe(0);
      expect(await resultadoSql(ambas, COMPLETAR, [deDentro, ajeno])).toBe(SIN_LLAVE);
    });
    expect(await resultadoSql(enCentro, COMPLETAR, [deDentro, propio])).toBe(1);
    await sinLlegar(async () => {
      for (const h of [null, propio, ajeno])
        expect(await resultadoSql(enCentro, COMPLETAR, [deDentro, h])).toBe(0);
    });
  });
});

describe('la estadía con el huésped adentro', () => {
  it('no se corre, se acorta, se suelta ni señala otra llegada, tampoco al cambiar de habitación', () =>
    sinLlegar(async () => {
      for (const [sql, valor] of [
        // Cambiar de habitación sí se puede (ADR-0037), pero solo eso.
        ['habitacion_id = $2, salida = salida + 1', t.ids[3]],
        ['habitacion_id = $2, entrada = entrada - 1', t.ids[3]],
        ['entrada = $2', dia(1)],
        ['entrada = $2', dia(-1)],
        ['salida = $2', dia(1)],
        ['liberada_por = $2', dentro],
        ['llegada_id = $2', suelta],
        ['llegada_id = $2', dePlaya],
      ])
        expect(
          await resultadoSql(ambas, `UPDATE public.estadias SET ${sql} WHERE reserva_id = $1`, [
            ...[dentro, valor],
          ]),
          sql,
        ).toBe(SOLO_ALARGA);
    }));

  it('no se señala la llegada de otra reserva, ni en otra sede, ni en una cancelada', () =>
    sinLlegar(async () => {
      for (const llegadaId of [deDentro, suelta, dePlaya, deB, randomUUID()])
        expect(await resultadoSql(ambas, SENALAR, [porLlegar, llegadaId])).toBe(SIN_LLAVE);
      for (const id of [enPlaya, enB, cancelada])
        expect(await resultadoSql(ambas, SENALAR, [id, null])).toBe(0);
    }));
});
