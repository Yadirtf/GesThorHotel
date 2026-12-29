import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { sinCambios } from './apoyo-cambios';
import { comoRol, dia, resultadoSql } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import { alojada } from './apoyo-llegadas';
import { deudora } from './apoyo-pagos-compania';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import {
  quienesSalen,
  type QuienesSalen,
  rutaSalida,
  salio,
  sinFuga,
  sinSalir,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#102, 0058): hasta dónde deja la base acortar una estadía. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const [SIN_PERMISO, REGLA, SIN_LLAVE] = ['42501', '23514', '23503'];
const de = (desde: number, hasta: number) => ({
  ...{ entrada: dia(desde), salida: dia(hasta), totalVisto: `${120_000 * (hasta - desde)}.00` },
});
const intacto = (trabajo: () => Promise<void>) => sinSalir(() => sinCambios(trabajo));
const PONER = 'UPDATE public.estadias SET salida = $2 WHERE reserva_id = $1';
let rosa: Empleado;
let h: QuienesSalen;
let [larga, hoy, tarde, sinLlegar, cerrada, deEmpresa, enPlaya, enB] = Array<string>(8).fill('');

usarIpsDesde(45568);
const limpiar = async () => {
  await limpiarTraslados();
  await limpiarHuespedes();
};
beforeAll(async () => {
  await limpiar();
  h = await quienesSalen(await como('dueno'), 10);
  const alla = await quienesSalen(await como('dueno', 'hotelA', playa), 1);
  const otro = await quienesSalen(await como('dueno', 'hotelB'), 1);
  [rosa] = (await recepcionistas(1)) as [Empleado];
  const [luz] = (await recepcionistas(1, 'hotelA', playa)) as [Empleado];
  const [leo] = (await recepcionistas(1, 'hotelB')) as [Empleado];
  ({ id: larga } = await h.debiendo(rosa.llamar, de(-1, 3)));
  ({ id: hoy } = await h.debiendo(rosa.llamar, de(0, 3)));
  ({ id: tarde } = await h.sinLlegada(rosa.llamar, de(-1, 3)));
  await alojada(rosa.llamar, tarde);
  ({ id: sinLlegar } = await h.sinLlegada(rosa.llamar, de(-1, 3)));
  ({ id: cerrada } = await h.pagada(rosa.llamar));
  await salio(rosa.llamar, cerrada);
  ({ id: deEmpresa } = await h.debiendo(rosa.llamar, de(-1, 3)));
  await deudora(deEmpresa, '480000');
  ({ id: enPlaya } = await alla.debiendo(luz.llamar, de(-1, 3)));
  ({ id: enB } = await otro.debiendo(leo.llamar, de(-1, 3)));
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

describe('acortar directo en la base', () => {
  it('no baja de hoy, ni de la primera noche, ni sin llegar, cerrada o con la empresa debiendo', () =>
    intacto(async () => {
      for (const [id, salida, codigo] of [
        [larga, dia(-1), REGLA],
        [larga, dia(-5), REGLA],
        [hoy, dia(0), REGLA],
        [tarde, dia(0), REGLA],
        [sinLlegar, dia(0), REGLA],
        [sinLlegar, dia(2), REGLA],
        [cerrada, dia(-1), REGLA],
        [deEmpresa, dia(0), SIN_LLAVE],
        [deEmpresa, dia(2), SIN_LLAVE],
      ] as const)
        expect(await resultadoSql(enCentro, PONER, [id, salida]), `${id} ${salida}`).toBe(codigo);
    }));

  it('ni dejando las noches, ni quitándolas sin acortar, ni con otra cosa en el mismo cambio', () =>
    intacto(async () => {
      expect(await resultadoSql(enCentro, PONER, [larga, dia(0)])).toBe(REGLA);
      const quitar = 'DELETE FROM public.noches_reserva WHERE reserva_id = $1 AND fecha >= $2';
      expect(await resultadoSql(enCentro, quitar, [larga, dia(1)])).toBe(REGLA);
      expect(await resultadoSql(enCentro, quitar, [cerrada, dia(-9)])).toBe(0);
      for (const [mas, valor] of [
        ['entrada', dia(0)],
        ['habitacion_id', h.ids[9]],
        ['salida_id', randomUUID()],
      ]) {
        const sql = `UPDATE public.estadias SET salida = $2, ${mas} = $3 WHERE reserva_id = $1`;
        expect(await resultadoSql(enCentro, sql, [larga, dia(0), valor]), mas).toBe(REGLA);
      }
      for (const llegada of [null, randomUUID()]) {
        const sql = 'UPDATE public.estadias SET salida = $2, llegada_id = $3 WHERE reserva_id = $1';
        expect([REGLA, SIN_LLAVE]).toContain(
          await resultadoSql(enCentro, sql, [larga, dia(0), llegada]),
        );
      }
    }));

  it('la de otra sede, la de otro hotel y con otros roles, no', () =>
    intacto(async () => {
      const ambas = { ...enCentro, sedes: [centro, playa] };
      for (const id of [enPlaya, enB])
        expect(await resultadoSql(ambas, PONER, [id, dia(0)])).toBe(0);
      const enOtro = { empresaId, activa: hotelB.sedeId };
      expect(await resultadoSql(enOtro, PONER, [enB, dia(0)])).toBe(0);
      for (const rol of ['gesthor_worker', 'gesthor_sesion', 'gesthor_lectura'])
        expect(await resultadoSql(enCentro, PONER, [larga, dia(0)], rol), rol).toBe(SIN_PERMISO);
      for (const sql of [
        'ALTER TABLE public.estadias DISABLE TRIGGER acortar_sin_traslado',
        'DROP TRIGGER acortar_sin_traslado ON public.estadias',
        'ALTER FUNCTION public.estadia_pasada_no_cambia() OWNER TO gesthor_app',
      ])
        expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
    }));

  it('quitar la llegada para acortar tampoco, y otra llegada inventada no baja la primera noche', () =>
    intacto(async () => {
      const intento = (trabajo: Parameters<typeof comoRol>[1]) =>
        comoRol(enCentro, async (c) => {
          await trabajo(c);
          await c.query('SET CONSTRAINTS ALL IMMEDIATE');
          throw Object.assign(new Error('pasó'), { code: 'PASÓ' });
        }).catch((e: { code?: string }) => e.code);
      const soltar = 'UPDATE public.estadias SET llegada_id = NULL WHERE reserva_id = $1';
      expect(
        await intento(async (c) => {
          await c.query(soltar, [larga]);
          await c.query(PONER, [larga, dia(0)]);
        }),
      ).toBe(REGLA);
      // Ayer no durmió ahí: llegó hoy. Con la misma transacción no se cambia por una llegada de ayer.
      expect(
        await intento(async (c) => {
          const id = randomUUID();
          await c.query(
            `INSERT INTO public.llegadas (empresa_id, sede_id, id, reserva_id, primera_noche)
             VALUES ($1, $2, $3, $4, $5)`,
            [empresaId, centro, id, tarde, dia(-1)],
          );
          await c.query('UPDATE public.estadias SET llegada_id = $2 WHERE reserva_id = $1', [
            ...[tarde, id],
          ]);
        }),
      ).toBe(REGLA);
    }));
});

it('con el huésped anotado, ni la respuesta ni el evento dicen quién es', async () => {
  const { huespedId, telefono } = await registrar(rosa.llamar, await ponerContacto('hotelA'));
  const { id } = await h.debiendo(rosa.llamar, { ...de(-1, 2), huespedId });
  const pedido = { salida: dia(0), totalVisto: '120000.00', versionVista: 2 };
  const r = await rosa.llamar('PUT', `${rutaSalida(id)}/anticipada`, pedido);
  sinFuga(r, 200, 'irse');
  const cargas = await consultar(
    `SELECT carga FROM plataforma.outbox
      WHERE tipo = 'folios.salida-anticipada' AND carga->>'reservaId' = $1`,
    [id],
  );
  expect(cargas).toHaveLength(1);
  for (const texto of [r.texto, JSON.stringify(cargas)])
    for (const dato of [telefono!, 'Sintética', '@']) expect(texto).not.toContain(dato);
});
