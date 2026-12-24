import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { apartado, sinTocar } from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { dia, resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#93): qué deja hacer la base sobre lo apartado. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const enAmbas = { ...enCentro, sedes: [centro, playa] };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
let mio: TipoSembrado;
let suyo: TipoSembrado;
let rosa: Llamar;
let vivo: { bloqueoId: string; grupoId: string };
let vecino: typeof vivo;
let ajeno: typeof vivo;

usarIpsDesde(13568);
beforeAll(async () => {
  await limpiar();
  mio = await enVenta(await como('dueno'), 6);
  suyo = await enVenta(await como('dueno', 'hotelA', playa), 2);
  const deOtro = await enVenta(await como('dueno', 'hotelB'), 2);
  rosa = (await recepcionistas(1))[0]!.llamar;
  vivo = (await apartado(rosa, mio.tipoId)).p;
  vecino = (await apartado((await recepcionistas(1, 'hotelA', playa))[0]!.llamar, suyo.tipoId)).p;
  ajeno = (await apartado((await recepcionistas(1, 'hotelB'))[0]!.llamar, deOtro.tipoId)).p;
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const BLOQUEO = `INSERT INTO public.bloqueos (empresa_id, sede_id, id, grupo_id, entrada, salida, hasta)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`;
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: empresaId, sede: centro, id: randomUUID(), grupo: vivo.grupoId },
    ...{ entrada: dia(10), salida: dia(12), hasta: dia(5) },
    ...cambios,
  });
const APARTADA = `INSERT INTO public.habitaciones_apartadas (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id)
                  VALUES ($1, $2, $3, $4, $5)`;

describe('permisos', () => {
  it('cambiar las noches, el grupo o las habitaciones, borrar o quitar la protección: ningún rol', () =>
    sinTocar(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          `UPDATE public.bloqueos SET entrada = '2030-01-01'`,
          'UPDATE public.bloqueos SET grupo_id = grupo_id',
          'UPDATE public.bloqueos SET sede_id = sede_id',
          'UPDATE public.habitaciones_apartadas SET habitacion_id = habitacion_id',
          'DELETE FROM public.bloqueos',
          'DELETE FROM public.habitaciones_apartadas',
          'TRUNCATE public.bloqueos CASCADE',
          'ALTER TABLE public.bloqueos DISABLE ROW LEVEL SECURITY',
          'ALTER TABLE public.estadias DISABLE TRIGGER estadia_sin_apartadas',
          'DROP POLICY cambiar_lo_vivo ON public.bloqueos',
          'DROP TRIGGER apartada_sin_cruces ON public.habitaciones_apartadas',
          `SET LOCAL session_replication_role = 'replica'`,
        ])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const tabla of ['bloqueos', 'habitaciones_apartadas'])
          expect(await resultadoSql(enCentro, `TABLE public.${tabla}`, [], rol)).toBe(SIN_PERMISO);
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee solo lo suyo y sin contexto nada', async () => {
    for (const [contexto, cuantos] of [
      [{}, 0],
      [{ empresaId }, 0],
      [enCentro, 1],
      [enAmbas, 2],
      [deB, 1],
      [{ empresaId, activa: hotelB.sedeId }, 0],
      [{ empresaId: hotelB.empresaId, activa: centro }, 0],
    ] as const)
      for (const tabla of ['bloqueos', 'habitaciones_apartadas'])
        expect(
          await resultadoSql(contexto, `SELECT 1 FROM public.${tabla}`),
          `${tabla} ${JSON.stringify(contexto)}`,
        ).toBe(cuantos);
  });

  it('soltar o prorrogar lo de otra sede, aun viéndola, u otra empresa: no toca nada', () =>
    sinTocar(async () => {
      for (const contexto of [enCentro, enAmbas])
        for (const { bloqueoId } of [vecino, ajeno])
          for (const sql of ['soltado = true', `hasta = '${dia(9)}'`])
            expect(
              await resultadoSql(contexto, `UPDATE public.bloqueos SET ${sql} WHERE id = $1`, [
                bloqueoId,
              ]),
            ).toBe(0);
    }));

  it('escribir en otra sede o empresa, o con grupo, habitación o tipo ajenos: imposible', () =>
    sinTocar(async () => {
      const enB = { empresa: hotelB.empresaId, sede: hotelB.sedeId, grupo: ajeno.grupoId };
      for (const [contexto, cambios] of [
        [enAmbas, { sede: playa, grupo: vecino.grupoId }],
        [enCentro, enB],
        [{}, {}],
      ] as const)
        expect(await resultadoSql(contexto, BLOQUEO, fila(cambios))).toBe(SIN_PERMISO);
      for (const { grupoId } of [vecino, ajeno])
        expect(await resultadoSql(enCentro, BLOQUEO, fila({ grupo: grupoId }))).toBe(SIN_LLAVE);
      const libre = mio.ids[5];
      const deVivo = [empresaId, centro, vivo.bloqueoId];
      for (const [habitacion, tipo] of [
        [suyo.ids[1], mio.tipoId],
        [libre, suyo.tipoId],
      ])
        expect(await resultadoSql(enCentro, APARTADA, [...deVivo, habitacion, tipo])).toBe(
          SIN_LLAVE,
        );
      const enPlaya = [empresaId, playa, vecino.bloqueoId, suyo.ids[1], suyo.tipoId];
      expect(await resultadoSql(enAmbas, APARTADA, enPlaya)).toBe(SIN_PERMISO);
    }));
});
