import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, dia, resultadoSql } from './apoyo-disponibilidad';
import { despedir, type Empleado, recepcionistas, vendida } from './apoyo-reservas';
import {
  anotado,
  quienesSalen,
  type QuienesSalen,
  salio,
  sinFuga,
  sinSalir,
  volver,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#102): qué deja hacer la base con las salidas. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const ambas = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, REGLA, SIN_LLAVE, REPETIDA] = ['42501', '23514', '23503', '23505'];
let h: QuienesSalen;
let [fuera, dentro, sinLlegar, futura, enPlaya, enB] = ['', '', '', '', '', ''];
let [deFuera, suelta, dePlaya, deB] = ['', '', '', ''];
let llegadaDeFuera = '';

usarIpsDesde(44032);
beforeAll(async () => {
  await limpiarTraslados();
  h = await quienesSalen(await como('dueno'), 6);
  const alla = await quienesSalen(await como('dueno', 'hotelA', playa), 1);
  const otro = await quienesSalen(await como('dueno', 'hotelB'), 1);
  const [rosa] = (await recepcionistas(1)) as [Empleado];
  const [luz] = (await recepcionistas(1, 'hotelA', playa)) as [Empleado];
  const [leo] = (await recepcionistas(1, 'hotelB')) as [Empleado];
  ({ id: fuera, llegadaId: llegadaDeFuera } = await h.pagada(rosa.llamar));
  ({ id: dentro } = await h.pagada(rosa.llamar));
  ({ id: sinLlegar } = await h.sinLlegada(rosa.llamar));
  futura = (
    await vendida(rosa.llamar, h.tipoId, {
      habitacionId: h.ids[5],
      entrada: dia(5),
      salida: dia(7),
    })
  ).p.reservaId;
  ({ id: enPlaya } = await alla.pagada(luz.llamar));
  ({ id: enB } = await otro.pagada(leo.llamar));
  suelta = await salio(rosa.llamar, dentro);
  sinFuga(await volver(rosa.llamar, dentro, suelta), 200, 'deshacer');
  deFuera = await salio(rosa.llamar, fuera);
  dePlaya = await salio(luz.llamar, enPlaya);
  deB = await salio(leo.llamar, enB);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

const ANOTAR =
  'INSERT INTO public.salidas (empresa_id, sede_id, id, reserva_id) VALUES ($1, $2, $3, $4)';
const SENALAR = 'UPDATE public.estadias SET salida_id = $2 WHERE reserva_id = $1';
type Fila = Partial<Record<'e' | 's' | 'id' | 'r', string>>;
const una = ({ e = empresaId, s = centro, id = randomUUID(), r = dentro }: Fila = {}) => [
  ...[e, s, id, r],
];

describe('las salidas', () => {
  it('no se borran ni se reescriben, y la hora no se elige', () =>
    sinSalir(async () => {
      for (const sql of [
        'DELETE FROM public.salidas',
        'TRUNCATE public.salidas CASCADE',
        ...['registrada_en', 'reserva_id', 'id', 'sede_id', 'empresa_id'].map(
          (c) => `UPDATE public.salidas SET ${c} = ${c}`,
        ),
        `INSERT INTO public.salidas (registrada_en) VALUES (now() + interval '9 days')`,
        'ALTER TABLE public.salidas DISABLE ROW LEVEL SECURITY',
        'DROP POLICY aislamiento ON public.salidas',
        'ALTER TABLE public.estadias DISABLE TRIGGER estadia_con_llegada',
        'CREATE OR REPLACE FUNCTION public.estadia_con_llegada() RETURNS trigger LANGUAGE sql AS $$ $$',
        `SET session_replication_role = 'replica'`,
      ])
        expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
      expect(await resultadoSql(enCentro, ANOTAR, una({ id: deFuera }))).toBe(REPETIDA);
      const pisar = `${ANOTAR} ON CONFLICT (empresa_id, id) DO UPDATE SET reserva_id = excluded.reserva_id`;
      expect(await resultadoSql(enCentro, pisar, una({ id: deFuera }))).toBe(SIN_PERMISO);
    }));

  it('los demás roles ni las anotan ni las señalan, y solo se ven las de sus sedes', async () => {
    await sinSalir(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_sesion', 'gesthor_lectura']) {
        expect(await resultadoSql(enCentro, ANOTAR, una(), rol), rol).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, SENALAR, [fuera, null], rol), rol).toBe(SIN_PERMISO);
        const leer = 'SELECT 1 FROM public.salidas';
        expect(await resultadoSql(enCentro, leer, [], rol), rol).toBe(SIN_PERMISO);
      }
    });
    const leidas = (contexto: Parameters<typeof comoRol>[0]) =>
      comoRol(contexto, async (c) =>
        (await c.query<{ id: string }>('SELECT id FROM public.salidas')).rows.map((f) => f.id),
      );
    for (const nada of [{}, { empresaId }, { empresaId, activa: hotelB.sedeId }])
      expect(await leidas(nada)).toEqual([]);
    expect((await leidas(enCentro)).sort()).toEqual([deFuera, suelta].sort());
    expect((await leidas(ambas)).sort()).toEqual([deFuera, suelta, dePlaya].sort());
  });

  it('no se anotan en otra sede, en otro hotel ni para una reserva ajena', () =>
    sinSalir(async () => {
      for (const fila of [
        una({ s: playa, r: enPlaya }),
        una({ e: hotelB.empresaId, s: hotelB.sedeId, r: enB }),
        una({ s: hotelB.sedeId, r: enB }),
      ])
        expect(await resultadoSql(ambas, ANOTAR, fila), String(fila)).toBe(SIN_PERMISO);
      for (const r of [enPlaya, enB, randomUUID()])
        expect(await resultadoSql(ambas, ANOTAR, una({ r })), r).toBe(SIN_LLAVE);
    }));
});

describe('la estadía', () => {
  it('cerrada no cambia nada, ni aunque se suelte a la vez', () =>
    sinSalir(async () => {
      for (const [cambio, valor] of [
        ['habitacion_id', h.ids[4]],
        ['entrada', dia(-2)],
        ['salida', dia(3)],
        ['salida', dia(-1)],
        ['llegada_id', null],
        ['llegada_id', randomUUID()],
        ['salida_id', suelta],
        ['salida_id', randomUUID()],
        ['liberada_por', fuera],
      ]) {
        const sql = `UPDATE public.estadias SET ${cambio} = $2`;
        const donde = 'WHERE reserva_id = $1';
        expect(await resultadoSql(ambas, `${sql} ${donde}`, [fuera, valor]), sql).toBe(REGLA);
        if (cambio === 'salida_id') continue;
        const soltando = `${sql}, salida_id = NULL ${donde}`;
        expect(await resultadoSql(ambas, soltando, [fuera, valor]), soltando).toBe(REGLA);
      }
      const noche = `INSERT INTO public.noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
                     VALUES ($1, $2, $3, $4, 1)`;
      expect(await resultadoSql(enCentro, noche, [empresaId, centro, fuera, dia(0)])).toBe(REGLA);
      const quitar = 'DELETE FROM public.noches_reserva WHERE reserva_id = $1';
      expect(await resultadoSql(enCentro, quitar, [fuera])).toBe(0);
    }));

  it('no sale quien no llegó, ni antes del día, ni con la salida de otra', () =>
    sinSalir(async () => {
      for (const id of [sinLlegar, futura])
        await comoRol(enCentro, async (c) => {
          const s = randomUUID();
          await c.query(ANOTAR, una({ id: s, r: id }));
          await c.query(SENALAR, [id, s]);
        }).then(
          () => expect.fail('salió sin llegar'),
          (e: { code?: string }) => expect(e.code).toBe(REGLA),
        );
      const juntas = `UPDATE public.estadias SET llegada_id = $2, salida_id = $3 WHERE reserva_id = $1`;
      expect(await resultadoSql(enCentro, juntas, [sinLlegar, llegadaDeFuera, deFuera])).toBe(
        REGLA,
      );
      for (const s of [deFuera, dePlaya, deB, randomUUID()])
        expect(await resultadoSql(ambas, SENALAR, [dentro, s]), s).toBe(SIN_LLAVE);
      for (const id of [enPlaya, enB])
        expect(await resultadoSql(ambas, SENALAR, [id, null])).toBe(0);
    }));

  it('una salida ya deshecha tampoco se vuelve a señalar desde la base', async () => {
    const r = await resultadoSql(enCentro, SENALAR, [dentro, suelta]);
    if (r === 1) await resultadoSql(enCentro, SENALAR, [dentro, null]);
    expect((await anotado(dentro)).vigente).toBeNull();
  });
});
