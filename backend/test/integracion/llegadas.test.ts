import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ocupacionDelDiaPg } from '../../src/modulos/reservas/infraestructura/ocupacion-del-dia-pg';
import { cuentaDeReservaPg } from '../../src/modulos/reservas/infraestructura/cuenta-de-reserva-pg';
import { compartir } from '../../src/compartido/infraestructura/base-datos/compartir-transaccion';
import { a, cambiar, codigoDe } from './apoyo-cambios';
import { hotelNuevo, s } from './apoyo-habitaciones';
import { cancelar, dia, ejecutor, hotel, insertar } from './apoyo-reservas';
import { alojable, deshacer, limpiar, llegar, preparar, registrarEn } from './apoyo-llegadas';

/** El check-in sobre la base real (#98): gesthor_app con RLS, el turno de la sede y lo que la base no deja hacer. */
const comoApp = (consulta: ReturnType<typeof sql>, quien = hotel.centro): Promise<string> =>
  ejecutor
    .ejecutar(contextoDe(quien), async (tx) => String((await tx.execute(consulta)).rowCount))
    .catch((e: unknown) => String((e as { cause?: Error }).cause?.message));

describe('registrar', () => {
  it('queda la llegada, sube la versión y repetirlo devuelve lo mismo', async () => {
    const { id } = await alojable();
    const llegadaId = randomUUID();
    const r = await llegar(id, { llegadaId });
    expect(r.ok && r.valor.llegada).toMatchObject({ llegadaId, primeraNoche: dia(0) });
    expect(r.ok && Date.now() - r.valor.llegada!.registradaEn.getTime()).toBeLessThan(60_000);
    expect(codigoDe(await llegar(id, { llegadaId }))).toBe('ok');
    const vista = await preparar.ejecutar(hotel.centro, id, false);
    expect(vista.ok && vista.valor).toMatchObject({ version: 2, otras: [] });
  });

  it('dos a la vez: una sola llegada', async () => {
    const { id } = await alojable();
    const codigos = await Promise.all([
      llegar(id),
      registrarEn().ejecutar(hotel.centro, {
        ...{ reservaId: id, llegadaId: randomUUID(), huespedId: null },
        ...{ versionVista: 1, yaEstaba: false },
      }),
    ]);
    expect(codigos.map(codigoDe).sort()).toEqual(['llegada.ya_registrada', 'ok']);
  });

  it('otra sede u otro hotel no la encuentra, y un id ajeno del mismo hotel no sirve', async () => {
    const { id } = await alojable();
    const otro = await hotelNuevo();
    for (const quien of [otro.centro, hotel.playa]) {
      expect(codigoDe(await llegar(id, {}, quien))).toBe('reserva.no_encontrada');
      expect(codigoDe(await preparar.ejecutar(quien, id, false))).toBe('reserva.no_encontrada');
    }
    const llegadaId = randomUUID();
    const enPlaya = await alojable(0, 2, hotel.playa);
    expect(codigoDe(await llegar(enPlaya.id, { llegadaId }, hotel.playa))).toBe('ok');
    expect(codigoDe(await llegar(id, { llegadaId }))).toBe('llegada.id_en_uso');
  });
});

describe('la habitación lista', () => {
  it('la que alguien usó después de limpiarla se marca otra vez y se entrega', async () => {
    const { id, habitacionId } = await alojable();
    await insertar(habitacionId, dia(-2), dia(0));
    // La limpiaron ayer: quien salió hoy durmió ahí después.
    await s.admin.pool.query(
      `SET session_replication_role = replica;
       UPDATE estados_habitacion SET marcada_en = now() - interval '1 day' WHERE habitacion_id = '${habitacionId}';
       SET session_replication_role = DEFAULT`,
    );
    expect(codigoDe(await llegar(id))).toBe('llegada.habitacion_no_lista');
    const vista = await preparar.ejecutar(hotel.centro, id, false);
    expect(vista.ok && vista.valor.habitacion).toMatchObject({ estado: 'limpia', lista: false });
    await limpiar(habitacionId);
    // De madrugada lo marcado todavía es de la noche en que durmió quien sale hoy.
    const { rows } = await s.admin.pool.query<{ noche: boolean }>(
      "SELECT (now() AT TIME ZONE 'America/Bogota')::time < '05:00' AS noche",
    );
    expect(codigoDe(await llegar(id))).toBe(rows[0]?.noche ? 'llegada.habitacion_no_lista' : 'ok');
  });

  it('ofrece las limpias y libres donde caben', async () => {
    const { id, otras } = await alojable(0, 2, hotel.centro, 4);
    await limpiar(otras[0]!);
    await limpiar(otras[1]!);
    await insertar(otras[1]!, dia(1), dia(3));
    const vista = await preparar.ejecutar(hotel.centro, id, false);
    const ids = vista.ok ? vista.valor.otras.map((h) => h.habitacionId) : [];
    expect(ids).toContain(otras[0]);
    expect(ids).not.toContain(otras[1]);
    expect(ids).not.toContain(otras[2]);
  });
});

describe('con el huésped adentro', () => {
  let id: string;
  let habitacionId: string;
  const llegadaId = randomUUID();
  beforeAll(async () => {
    ({ id, habitacionId } = await alojable());
    expect(codigoDe(await llegar(id, { llegadaId }))).toBe('ok');
  });

  it('se alarga, y no se mueve, se acorta ni se cancela', async () => {
    const alargar = { ...a(id, habitacionId, 0, 3), versionVista: 2, totalVisto: '360000.00' };
    const acortar = { ...a(id, habitacionId, 0, 1), versionVista: 2, totalVisto: '120000.00' };
    expect(codigoDe(await cambiar.ejecutar(hotel.centro, acortar))).toBe('reserva.ya_llego');
    expect(codigoDe(await cambiar.ejecutar(hotel.centro, alargar))).toBe('ok');
    const fin = { reservaId: id, motivo: 'hotel', penalidadVista: '0.00' } as const;
    expect(codigoDe(await cancelar.ejecutar(hotel.centro, fin))).toBe('reserva.ya_llego');
  });

  it('la base tampoco lo deja, aunque el código se equivoque', async () => {
    const de = sql`WHERE reserva_id = ${id}`;
    const SOLO_SE_ALARGA = /ya llegó, solo se alarga/;
    expect(await comoApp(sql`UPDATE estadias SET salida = ${dia(1)} ${de}`)).toMatch(
      SOLO_SE_ALARGA,
    );
    expect(await comoApp(sql`UPDATE estadias SET liberada_por = reserva_id ${de}`)).toMatch(
      /estadias_llego_o_se_solto|solo las suelta|cancel/,
    );
    const otra = await alojable();
    const ajena = randomUUID();
    await llegar(otra.id, { llegadaId: ajena });
    expect(await comoApp(sql`UPDATE estadias SET llegada_id = ${ajena} ${de}`)).toMatch(
      SOLO_SE_ALARGA,
    );
  });

  it('lo anotado no se cambia ni se borra; solo se completa quien faltaba', async () => {
    const de = sql`WHERE id = ${llegadaId}`;
    expect(await comoApp(sql`DELETE FROM llegadas ${de}`)).toMatch(/permission denied/);
    expect(await comoApp(sql`UPDATE llegadas SET primera_noche = ${dia(1)} ${de}`)).toMatch(
      /permission denied/,
    );
    expect(await comoApp(sql`UPDATE llegadas SET huesped_id = NULL ${de}`, hotel.playa)).toBe('0');
  });

  it('se deshace una vez y la llegada queda anotada', async () => {
    expect(codigoDe(await deshacer(id, llegadaId))).toBe('ok');
    expect(codigoDe(await deshacer(id, llegadaId))).toBe('ok');
    const { rows } = await s.admin.pool.query(
      `SELECT count(*)::int AS cuantas, (SELECT llegada_id FROM estadias WHERE reserva_id = $1) AS vigente
         FROM llegadas WHERE reserva_id = $1`,
      [id],
    );
    expect(rows).toEqual([{ cuantas: 1, vigente: null }]);
    expect(codigoDe(await llegar(id, { llegadaId, versionVista: 4 }))).toBe('llegada.deshecha');
  });
});

describe('quien no se quedó', () => {
  it('la habitación que usó no se entrega a otro sin limpiarla', async () => {
    const { id, habitacionId } = await alojable();
    const llegadaId = randomUUID();
    expect(codigoDe(await llegar(id, { llegadaId }))).toBe('ok');
    expect(codigoDe(await deshacer(id, llegadaId, hotel.centro, 'no-se-quedo'))).toBe('ok');
    const { rows } = await s.admin.pool.query(
      'SELECT estado FROM estados_habitacion WHERE habitacion_id = $1',
      [habitacionId],
    );
    expect(rows).toEqual([{ estado: 'sucia' }]);
  });
});

describe('lo que otros módulos leen', () => {
  const leer = <T>(trabajo: (tx: ReturnType<typeof compartir>) => Promise<T>): Promise<T> =>
    ejecutor.ejecutar({ ...contextoDe(hotel.centro), soloLectura: true }, (tx) =>
      trabajo(compartir(tx)),
    );

  it('quien llegó un día después no durmió ahí la primera noche', async () => {
    const [puntual, tarde] = [await alojable(-1, 2), await alojable(-1, 2)];
    expect(codigoDe(await llegar(puntual.id, { yaEstaba: true }))).toBe('ok');
    expect(codigoDe(await llegar(tarde.id))).toBe('ok');
    await s.admin.pool.query('UPDATE llegadas SET primera_noche = $2 WHERE reserva_id = $1', [
      ...[tarde.id, dia(0)],
    ]);
    const durmieron = await leer((tx) => ocupacionDelDiaPg.leer(tx, dia(0)));
    expect(durmieron.get(puntual.habitacionId)).toMatchObject({
      situacion: 'sigue',
      yaSalio: false,
    });
    expect(durmieron.has(tarde.habitacionId)).toBe(false);
  });

  it('quien llegó deja de estar por llegar', async () => {
    const { id } = await alojable();
    const faltan = async () =>
      (await leer((tx) => cuentaDeReservaPg.porLlegar(tx, dia(0)))).find((r) => r.reservaId === id)
        ?.porLlegar;
    expect(await faltan()).toBe(true);
    await llegar(id);
    expect(await faltan()).toBe(false);
  });
});
