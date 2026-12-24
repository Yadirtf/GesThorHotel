import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { sinTocar } from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { confirmado, enBase, integros, type Lote, lote, otroId } from './apoyo-confirmar';
import { comoRol, dia, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#93, migración 0045): qué deja hacer la base con lo confirmado. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const enAmbas = { ...enCentro, sedes: [centro, playa] };
const SIN_PERMISO = '42501';
const CRUCE = '23P01';
const CONFIRMAR = `UPDATE public.habitaciones_apartadas SET confirmada = true WHERE bloqueo_id = $1`;
const DESHACER = `UPDATE public.habitaciones_apartadas SET confirmada = false WHERE bloqueo_id = $1`;
let mio: TipoSembrado;
let rosa: Llamar;
let vivo: Lote;
let parte: Lote;
let vecino: Lote;
let ajeno: Lote;

usarIpsDesde(15360);
beforeAll(async () => {
  await limpiar();
  mio = await enVenta(await como('dueno'), 8);
  const suyo = await enVenta(await como('dueno', 'hotelA', playa), 2);
  const deOtro = await enVenta(await como('dueno', 'hotelB'), 2);
  const [una] = await recepcionistas(1);
  const [enPlaya] = await recepcionistas(1, 'hotelA', playa);
  const [enB] = await recepcionistas(1, 'hotelB');
  if (!una || !enPlaya || !enB) throw new Error('sin personal');
  rosa = una.llamar;
  vivo = await lote(rosa, mio.tipoId, 2);
  parte = await lote(rosa, mio.tipoId, 2);
  await confirmado(rosa, parte);
  vecino = await lote(enPlaya.llamar, suyo.tipoId);
  ajeno = await lote(enB.llamar, deOtro.tipoId);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

describe('la marca de confirmada', () => {
  it('no se quita ni se deja en falso, de ninguna manera', () =>
    sinTocar(async () => {
      expect(await resultadoSql(enCentro, DESHACER, [vivo.bloqueoId]), 'falso a falso').toBe(
        SIN_PERMISO,
      );
      // La mitad ya vendida no se ve al cambiar; la pendiente no admite falso.
      expect(await resultadoSql(enCentro, DESHACER, [parte.bloqueoId])).toBe(SIN_PERMISO);
      const soloHechas = `${DESHACER} AND confirmada`;
      for (const contexto of [enCentro, enAmbas])
        expect(await resultadoSql(contexto, soloHechas, [parte.bloqueoId])).toBe(0);
      const [hecha] = (await enBase(parte.bloqueoId)).confirmadas;
      const poner = `INSERT INTO public.habitaciones_apartadas
          (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id) VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (empresa_id, sede_id, bloqueo_id, habitacion_id) DO UPDATE SET confirmada = false`;
      const fila = [empresaId, centro, parte.bloqueoId, hecha, mio.tipoId];
      expect(await resultadoSql(enCentro, poner, fila)).toBe(SIN_PERMISO);
    }));

  it('no nace puesta, y con ella no se cambia ni se borra nada más', () =>
    sinTocar(async () => {
      const nacer = `INSERT INTO public.habitaciones_apartadas
          (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id, confirmada) VALUES ($1, $2, $3, $4, $5, true)`;
      const fila = [empresaId, centro, vivo.bloqueoId, mio.ids[7], mio.tipoId];
      expect(await resultadoSql(enCentro, nacer, fila)).toBe(SIN_PERMISO);
      for (const sql of [
        'UPDATE public.habitaciones_apartadas SET confirmada = true, tipo_id = tipo_id',
        'UPDATE public.habitaciones_apartadas SET confirmada = true, bloqueo_id = bloqueo_id',
        'DELETE FROM public.habitaciones_apartadas WHERE confirmada',
        'DROP POLICY confirmar_una_vez ON public.habitaciones_apartadas',
        'ALTER TABLE public.habitaciones_apartadas ALTER confirmada DROP NOT NULL',
      ])
        expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        expect(await resultadoSql(enCentro, CONFIRMAR, [vivo.bloqueoId], rol), rol).toBe(
          SIN_PERMISO,
        );
    }));

  it('la de otra sede, aun viéndola, la de otra empresa o sin contexto: no toca nada', () =>
    sinTocar(async () => {
      for (const contexto of [enCentro, enAmbas])
        for (const { bloqueoId } of [vecino, ajeno])
          expect(await resultadoSql(contexto, CONFIRMAR, [bloqueoId])).toBe(0);
      for (const contexto of [
        {},
        { empresaId },
        { empresaId, activa: playa, sedes: [centro, playa] },
        { empresaId: hotelB.empresaId, activa: centro },
        { empresaId, activa: hotelB.sedeId },
      ])
        expect(await resultadoSql(contexto, CONFIRMAR, [vivo.bloqueoId])).toBe(0);
    }));
});

describe('lo que la marca deja vender', () => {
  /** Vende esa habitación por SQL, con otras cosas antes en la misma transacción. */
  const venderSql = (habitacion: string | undefined, antes: string[], bloqueoId: string) =>
    comoRol(enCentro, async (c) => {
      const reserva = otroId();
      for (const sql of antes) await c.query(sql, [bloqueoId]);
      await c.query(
        `INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
         VALUES ($1, $2, $3, 9001, $4, 2, 1)`,
        [empresaId, centro, reserva, mio.tipoId],
      );
      await c.query(
        `INSERT INTO public.estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
         VALUES ($1, $2, gen_random_uuid(), $3, $4, $5, $6)`,
        [empresaId, centro, habitacion, dia(10), dia(12), reserva],
      );
    });

  it('sin marcarla sigue protegida, y la confirmada no se vende dos veces', () =>
    sinTocar(async () => {
      const [pendiente] = (await enBase(vivo.bloqueoId)).apartadas;
      const { apartadas, confirmadas } = await enBase(parte.bloqueoId);
      for (const [habitacion, bloqueoId] of [
        [pendiente, vivo.bloqueoId],
        [apartadas[0], parte.bloqueoId],
        [confirmadas[0], parte.bloqueoId],
      ] as const)
        await expect(venderSql(habitacion, [], bloqueoId)).rejects.toMatchObject({ code: CRUCE });
      // Marcar las de un lote no abre las de otro.
      const intento = venderSql(pendiente, [CONFIRMAR], parte.bloqueoId);
      await expect(intento).rejects.toMatchObject({ code: CRUCE });
    }));

  it('una habitación confirmada no entra en otro lote mientras siga vendida', () =>
    sinTocar(async () => {
      const [hecha] = (await enBase(parte.bloqueoId)).confirmadas;
      const intento = comoRol(enCentro, async (c) => {
        const id = otroId();
        await c.query(
          `INSERT INTO public.bloqueos (empresa_id, sede_id, id, grupo_id, entrada, salida, hasta)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [empresaId, centro, id, vivo.grupoId, dia(11), dia(13), dia(5)],
        );
        await c.query(
          `INSERT INTO public.habitaciones_apartadas (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [empresaId, centro, id, hecha, mio.tipoId],
        );
      });
      await expect(intento).rejects.toMatchObject({ code: CRUCE });
    }));
});

it('todo lo confirmado quedó completo', integros);
