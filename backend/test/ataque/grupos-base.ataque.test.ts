import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import { sinVender, vendido } from './apoyo-grupos';
import { limpiarHuespedes, ponerContacto, sembrarFicha } from './apoyo-huespedes';
import { despedir, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#93): qué deja hacer la base sobre los grupos y su columna en reservas. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
const REPETIDO = '23505';
const FUERA_DE_RANGO = '23514';
let mio: TipoSembrado;
let grupo: string;
let vecino: string;
let ajeno: string;
let suelta: string;
let huespedB: string;

usarIpsDesde(10752);
beforeAll(async () => {
  await limpiarHuespedes();
  await restaurarHoteles();
  mio = await enVenta(await como('dueno'), 4);
  const suyo = await enVenta(await como('dueno', 'hotelA', playa), 2);
  const deOtro = await enVenta(await como('dueno', 'hotelB'), 2);
  const llamar = (await recepcionistas(1))[0]!.llamar;
  grupo = (await vendido(llamar, mio.tipoId)).p.grupoId;
  suelta = (await vendida(llamar, mio.tipoId)).p.reservaId;
  const enPlaya = (await recepcionistas(1, 'hotelA', playa))[0]!.llamar;
  vecino = (await vendido(enPlaya, suyo.tipoId)).p.grupoId;
  const enB = (await recepcionistas(1, 'hotelB'))[0]!.llamar;
  ajeno = (await vendido(enB, deOtro.tipoId)).p.grupoId;
  huespedB = (await sembrarFicha('hotelB', await ponerContacto('hotelB'))).huespedId;
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
  await limpiarHuespedes();
});

const GRUPO = `INSERT INTO public.grupos (empresa_id, sede_id, id, numero, huesped_id)
               VALUES ($1, $2, $3, $4, $5)`;
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: empresaId, sede: centro, id: randomUUID(), numero: 500, huesped: null },
    ...cambios,
  });
const RESERVA = `INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica, grupo_id)
                 VALUES ($1, $2, $3, 5000, $4, 2, 1, $5)`;

describe('permisos', () => {
  it('cambiar el responsable, el grupo de una reserva, borrar o quitar la protección: ningún rol', () =>
    sinVender(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          'UPDATE public.grupos SET huesped_id = NULL',
          'UPDATE public.grupos SET numero = numero + 1',
          'UPDATE public.grupos SET sede_id = sede_id',
          'UPDATE public.reservas SET grupo_id = NULL',
          `UPDATE public.reservas SET grupo_id = '${grupo}' WHERE id = '${suelta}'`,
          'DELETE FROM public.grupos',
          'TRUNCATE public.grupos CASCADE',
          'SELECT 1 FROM public.grupos FOR UPDATE',
          'ALTER TABLE public.grupos DISABLE ROW LEVEL SECURITY',
          'ALTER TABLE public.reservas DROP CONSTRAINT reservas_grupo',
          'DROP POLICY aislamiento ON public.grupos',
          'DROP TABLE public.grupos CASCADE',
        ])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
    }));

  it('repetir la llave no cambia al responsable; los demás roles ni leen ni insertan', () =>
    sinVender(async () => {
      const cola =
        ' ON CONFLICT (empresa_id, sede_id, id) DO UPDATE SET huesped_id = excluded.huesped_id';
      expect(await resultadoSql(enCentro, GRUPO + cola, fila({ id: grupo }))).toBe(SIN_PERMISO);
      expect(await resultadoSql(enCentro, GRUPO, fila({ id: grupo }))).toBe(REPETIDO);
      expect(await resultadoSql(enCentro, GRUPO, fila({ numero: 1 }))).toBe(REPETIDO);
      for (const numero of [0, -1])
        expect(await resultadoSql(enCentro, GRUPO, fila({ numero }))).toBe(FUERA_DE_RANGO);
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        expect(await resultadoSql(enCentro, 'TABLE public.grupos', [], rol)).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, GRUPO, fila(), rol)).toBe(SIN_PERMISO);
      }
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee solo lo suyo y sin contexto nada', async () => {
    for (const [contexto, cuantos] of [
      [{}, 0],
      [{ empresaId }, 0],
      [enCentro, 1],
      [{ ...enCentro, sedes: [centro, playa] }, 2],
      [deB, 1],
      [{ empresaId, activa: hotelB.sedeId }, 0],
      [{ empresaId: hotelB.empresaId, activa: centro }, 0],
    ] as const)
      expect(
        await resultadoSql(contexto, 'SELECT 1 FROM public.grupos'),
        JSON.stringify(contexto),
      ).toBe(cuantos);
  });

  it('abrir un grupo en otra sede, otra empresa o sin contexto: RLS lo impide', () =>
    sinVender(async () => {
      const enB = { empresa: hotelB.empresaId, sede: hotelB.sedeId };
      for (const [contexto, cambios] of [
        [{ ...enCentro, sedes: [centro, playa] }, { sede: playa }],
        [enCentro, enB],
        [{}, {}],
      ] as const)
        expect(await resultadoSql(contexto, GRUPO, fila(cambios))).toBe(SIN_PERMISO);
    }));

  it('responsable de otra empresa o reserva en el grupo de otra sede o empresa: la llave lo impide', () =>
    sinVender(async () => {
      for (const huesped of [huespedB, randomUUID()])
        expect(await resultadoSql(enCentro, GRUPO, fila({ huesped }))).toBe(SIN_LLAVE);
      for (const de of [vecino, ajeno, randomUUID()]) {
        const valores = [empresaId, centro, randomUUID(), mio.tipoId, de];
        expect(await resultadoSql(enCentro, RESERVA, valores)).toBe(SIN_LLAVE);
      }
    }));
});
