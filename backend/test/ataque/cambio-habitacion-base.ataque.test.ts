import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  enOrden,
  intacto,
  limpiasDe,
  type Limpias,
  paso,
  primero,
  sinFuga,
} from './apoyo-cambio-habitacion';
import { comoRol, dia, resultadoSql } from './apoyo-disponibilidad';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, recepcionistas } from './apoyo-reservas';
import { quienesSalen, salio } from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#103, 0059): qué deja la base escribir de dónde durmió alguien. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const [SIN_PERMISO, REGLA, CRUCE] = ['42501', '23514', '23P01'];
const PASAR = 'UPDATE public.estadias SET habitacion_id = $2 WHERE reserva_id = $1';
const ANOTAR = `INSERT INTO public.habitaciones_dejadas
  (empresa_id, sede_id, reserva_id, habitacion_id, desde, hasta) VALUES ($1, $2, $3, $4, $5, $6)`;
let h: Limpias;
let rosa: Llamar;
let cambiado: { id: string; a: string; c: string };
let [otro, sinLlegar, seVa, cerrada, enPlaya, enB, libre] = Array<string>(7).fill('');

usarIpsDesde(49408);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  h = await limpiasDe(dueno, 16);
  const alla = await limpiasDe(await como('dueno', 'hotelA', playa), 3);
  const suyo = await limpiasDe(await como('dueno', 'hotelB'), 3);
  const quien = async (hotel: 'hotelA' | 'hotelB' = 'hotelA', sede?: string) =>
    primero(await recepcionistas(1, hotel, sede)).llamar;
  rosa = await quien();
  const x = await h.adentro(rosa);
  cambiado = { ...x, c: h.libre() };
  await paso(rosa, x.id, cambiado.c);
  ({ id: otro } = await h.adentro(rosa));
  ({ id: sinLlegar } = await h.reservada(rosa));
  const salen = await quienesSalen(dueno, 2);
  ({ id: seVa } = await salen.debiendo(rosa));
  ({ id: cerrada } = await salen.pagada(rosa));
  await salio(rosa, cerrada);
  const luz = await quien('hotelA', playa);
  const y = await alla.adentro(luz);
  await paso(luz, y.id, alla.libre());
  enPlaya = y.id;
  const leo = await quien('hotelB');
  const z = await suyo.adentro(leo);
  await paso(leo, z.id, suyo.libre());
  enB = z.id;
  libre = h.libre();
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('lo que durmió', () => {
  it('no se inventa, ni con un disparador propio, ni se cambia, borra o vacía', () =>
    intacto(async () => {
      const fila = [empresaId, centro, cambiado.id, libre, dia(-3), dia(-1)];
      expect(await resultadoSql(enCentro, ANOTAR, fila)).toBe(REGLA);
      expect(await resultadoSql(enCentro, `${ANOTAR} ON CONFLICT DO NOTHING`, fila)).toBe(REGLA);
      // Dentro de un bloque no es un disparador.
      const bloque = `DO $x$ BEGIN INSERT INTO public.habitaciones_dejadas
        VALUES ('${empresaId}', '${centro}', '${cambiado.id}', '${libre}', '${dia(-3)}', '${dia(-1)}'); END $x$`;
      expect(await resultadoSql(enCentro, bloque)).toBe(REGLA);
      for (const sql of [
        'CREATE TEMP TABLE trampa (x int)',
        'CREATE TABLE public.trampa (x int)',
        'CREATE FUNCTION public.trampa() RETURNS trigger LANGUAGE plpgsql AS $x$ BEGIN RETURN NULL; END $x$',
        'CREATE FUNCTION pg_temp.trampa() RETURNS trigger LANGUAGE plpgsql AS $x$ BEGIN RETURN NULL; END $x$',
        'CREATE TRIGGER t AFTER INSERT ON public.estadias FOR EACH ROW EXECUTE FUNCTION public.anotar_habitacion_dejada()',
        'ALTER TABLE public.habitaciones_dejadas DISABLE TRIGGER dejada_solo_al_cambiar',
        'ALTER TABLE public.habitaciones_dejadas NO FORCE ROW LEVEL SECURITY',
        'DROP TRIGGER anotar_habitacion_dejada ON public.estadias',
        'SET LOCAL session_replication_role = replica',
        'UPDATE public.habitaciones_dejadas SET hasta = desde + 1',
        'DELETE FROM public.habitaciones_dejadas',
        'TRUNCATE public.habitaciones_dejadas',
        'SELECT 1 FROM public.habitaciones_dejadas FOR UPDATE',
        'SELECT public.anotar_habitacion_dejada()',
      ])
        expect([SIN_PERMISO, '0A000'], sql).toContain(await resultadoSql(enCentro, sql));
    }));

  it('solo se ve en su hotel y su sede, y solo la leen los roles que la necesitan', async () => {
    const leer = 'SELECT 1 FROM public.habitaciones_dejadas WHERE reserva_id = $1';
    const enB1 = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
    const enPlaya1 = { empresaId, activa: playa };
    expect(await resultadoSql(enCentro, leer, [cambiado.id])).toBe(1);
    for (const [contexto, id] of [
      [enCentro, enPlaya],
      [enCentro, enB],
      [enPlaya1, cambiado.id],
      [enB1, cambiado.id],
      [{ empresaId, activa: hotelB.sedeId }, enB],
      [{}, cambiado.id],
    ] as const)
      expect(await resultadoSql(contexto, leer, [id])).toBe(0);
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      expect([SIN_PERMISO], rol).toContain(await resultadoSql(enCentro, leer, [cambiado.id], rol));
  });
});

describe('la estadía', () => {
  it('nadie dice desde cuándo está, ni la mueve con otra cosa, ni si no llegó, se va o ya salió', () =>
    intacto(async () => {
      for (const valor of ['NULL', 'salida', 'entrada + 1'])
        expect(
          await resultadoSql(
            enCentro,
            `UPDATE public.estadias SET habitacion_desde = ${valor} WHERE reserva_id = $1`,
            [cambiado.id],
          ),
        ).toBe(SIN_PERMISO);
      expect(
        await resultadoSql(
          enCentro,
          `INSERT INTO public.estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id, habitacion_desde)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $6)`,
          [empresaId, centro, randomUUID(), cambiado.c, dia(0), dia(1), otro],
        ),
      ).toBe(SIN_PERMISO);
      for (const id of [sinLlegar, seVa, cerrada])
        expect(await resultadoSql(enCentro, PASAR, [id, libre]), id).toBe(REGLA);
      for (const mas of ['salida = salida + 1', 'entrada = entrada + 1', 'llegada_id = NULL'])
        expect(
          await resultadoSql(enCentro, PASAR.replace(' WHERE', `, ${mas} WHERE`), [otro, libre]),
          mas,
        ).toBe(REGLA);
      // Ni quitándole el check-in antes, en la misma transacción.
      const soltar = comoRol(enCentro, async (c) => {
        await c.query('UPDATE public.estadias SET llegada_id = NULL WHERE reserva_id = $1', [otro]);
        await c.query(PASAR, [otro, libre]);
      });
      await expect(soltar).rejects.toMatchObject({ code: REGLA });
    }));

  it('ni a una ocupada, de otra sede u otro hotel, ni la de otros', () =>
    intacto(async () => {
      expect(await resultadoSql(enCentro, PASAR, [otro, cambiado.c])).toBe(CRUCE);
      const ajena = await comoRol({ empresaId, activa: playa }, async (c) =>
        c.query<{ id: string }>('SELECT id FROM public.habitaciones LIMIT 1'),
      );
      expect(await resultadoSql(enCentro, PASAR, [otro, primero(ajena.rows).id])).toBe('23503');
      for (const contexto of [enCentro, { ...enCentro, sedes: [centro, playa] }])
        for (const id of [enPlaya, enB])
          expect([0, SIN_PERMISO]).toContain(await resultadoSql(contexto, PASAR, [id, libre]));
    }));

  it('por SQL directo también queda anotado, y con otra sede entre las visibles', async () => {
    const ambas = { ...enCentro, sedes: [playa] };
    const { id } = await h.adentro(rosa);
    const [uno, dos] = [h.libre(), h.libre()];
    expect(await resultadoSql(enCentro, PASAR, [id, uno])).toBe(1);
    await enOrden();
    // Sin ver la sede activa no la encuentra: no pasa a medias.
    expect(await resultadoSql(ambas, PASAR, [id, dos])).toBe(0);
    await enOrden();
    sinFuga(await rosa('GET', `/api/v1/reservas/${id}`), 200, 'ver la reserva');
  });
});
