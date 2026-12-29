import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { compartir } from '../../src/compartido/infraestructura/base-datos/compartir-transaccion';
import { ocupacionDelDiaPg } from '../../src/modulos/reservas/infraestructura/ocupacion-del-dia-pg';
import { a, cambiar, codigoDe } from './apoyo-cambios';
import { codigo, hotelNuevo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { deshacer, limpiar, llegar } from './apoyo-llegadas';
import {
  consumo,
  dos,
  estadoDe,
  pagada,
  pagar,
  saleHoy,
  salir,
  siguiente,
  uno,
  volver,
} from './apoyo-salidas';
import { dia, ejecutor, hotel } from './apoyo-reservas';

const comoApp = (consulta: ReturnType<typeof sql>): Promise<string> =>
  ejecutor
    .ejecutar(contextoDe(hotel.centro), async (tx) => String((await tx.execute(consulta)).rowCount))
    .catch((e: unknown) => String((e as { cause?: Error }).cause?.message));
const cierres = async (reservaId: string) =>
  (
    await filas<{ tipo: string }>(
      `SELECT tipo FROM plataforma.outbox
        WHERE carga->>'reservaId' = $1 AND tipo IN ('folios.estadia-cerrada', 'folios.salida-deshecha')
        ORDER BY ocurrido_en`,
      [reservaId],
    )
  ).map((e) => e.tipo);
describe('hacer el check-out', () => {
  it('con la cuenta en cero sale, la habitación queda sucia y repetirlo no hace más', async () => {
    const { id, habitacionId } = await pagada();
    await limpiar(habitacionId).catch(() => undefined);
    const salidaId = randomUUID();
    expect([await salir(id, salidaId), await salir(id, salidaId, dos)]).toEqual(['ok', 'ok']);
    expect(await salir(id)).toBe('salida.ya_registrada');
    expect(await estadoDe(habitacionId)).toBe('sucia');
    expect(await cierres(id)).toEqual(['folios.estadia-cerrada']);
    const hoy = await ejecutor.ejecutar(contextoDe(hotel.centro), (tx) =>
      ocupacionDelDiaPg.leer(compartir(tx), dia(0)),
    );
    expect(hoy.get(habitacionId)).toEqual({ situacion: 'sale', yaSalio: true });
  });

  it('debiendo no sale, tampoco en otra sede ni en otro hotel', async () => {
    const { id } = await saleHoy();
    expect(await salir(id)).toBe('salida.saldo_pendiente');
    expect(await pagar(id)).toBe('ok');
    const otro = await hotelNuevo();
    for (const quien of [otro.centro, hotel.playa]) {
      expect(await salir(id, randomUUID(), uno, quien)).toBe('folio.reserva_no_encontrada');
    }
    const usado = randomUUID();
    expect(await salir((await pagada(hotel.playa)).id, usado, uno, hotel.playa)).toBe('ok');
    expect(await salir(id, usado)).toBe('salida.id_en_uso');
    expect(await cierres(id)).toEqual([]);
  });

  it('dos a la vez: un solo check-out', async () => {
    const { id } = await pagada();
    const juntos = await Promise.all([salir(id), salir(id, randomUUID(), dos)]);
    expect(juntos.sort()).toEqual(['ok', 'salida.ya_registrada']);
    expect(await cierres(id)).toHaveLength(1);
  });

  it('con un consumo a la vez, o sale sin él o se queda debiéndolo', async () => {
    for (let i = 0; i < 4; i += 1) {
      const { id } = await pagada();
      const juntos = await Promise.all([salir(id), consumo(id, dos)]);
      expect([
        ['ok', 'folio.estadia_cerrada'],
        ['salida.saldo_pendiente', 'ok'],
      ]).toContainEqual(juntos);
    }
  });

  it('después no cambian las fechas ni se deshace el check-in', async () => {
    const { id, habitacionId } = await pagada();
    const [llegada] = await filas<{ id: string }>(
      'SELECT llegada_id AS id FROM estadias WHERE reserva_id = $1',
      [id],
    );
    expect(await salir(id)).toBe('ok');
    const alargar = { ...a(id, habitacionId, -1, 1), versionVista: 3, totalVisto: '240000.00' };
    expect(codigoDe(await cambiar.ejecutar(hotel.centro, alargar))).toBe('reserva.ya_salio');
    expect(codigo(await deshacer(id, llegada!.id))).toBe('reserva.ya_salio');
  });
});

describe('deshacerlo', () => {
  it('vuelve a estar adentro, y lo que pasó queda anotado', async () => {
    const { id, habitacionId } = await pagada();
    const salidaId = randomUUID();
    await salir(id, salidaId);
    await limpiar(habitacionId);
    expect(await volver(id, salidaId)).toBe('ok');
    expect(await volver(id, salidaId, dos)).toBe('ok');
    expect(await estadoDe(habitacionId)).toBe('sucia');
    expect(await cierres(id)).toEqual(['folios.estadia-cerrada', 'folios.salida-deshecha']);
    expect(await salir(id, salidaId)).toBe('salida.deshecha');
    expect(await salir(id)).toBe('ok');
    const { length } = await filas('SELECT id FROM salidas WHERE reserva_id = $1', [id]);
    expect(length).toBe(2);
  });

  it('no, si quien sigue ya hizo su check-in; que solo la haya reservado no estorba', async () => {
    const { id, habitacionId } = await pagada();
    const otra = await siguiente(habitacionId, habitacionId);
    const [primera, segunda] = [randomUUID(), randomUUID()];
    await salir(id, primera);
    expect(await volver(id, primera)).toBe('ok');
    expect(await salir(id, segunda)).toBe('ok');
    await limpiar(habitacionId);
    expect(codigo(await llegar(otra))).toBe('ok');
    expect(await volver(id, segunda)).toBe('salida.habitacion_ocupada');
    expect(await estadoDe(habitacionId)).toBe('limpia');
  });

  it('a la vez que la llegada del siguiente: uno de los dos, nunca los dos adentro', async () => {
    for (let i = 0; i < 3; i += 1) {
      const { id, habitacionId } = await pagada();
      const otra = await siguiente(habitacionId, habitacionId);
      const salidaId = randomUUID();
      await salir(id, salidaId);
      await limpiar(habitacionId);
      const [regreso, llego] = await Promise.all([
        volver(id, salidaId, dos),
        llegar(otra).then(codigo),
      ]);
      expect([regreso, llego].filter((r) => r === 'ok')).toHaveLength(1);
    }
  });
});

describe('lo que la base no deja, aunque el código se equivoque', () => {
  it('ni salir sin haber llegado o antes del día, ni cambiar a quien ya salió', async () => {
    const { id } = await pagada();
    const { id: ajena } = await pagada();
    const [mia, suya] = [randomUUID(), randomUUID()];
    await salir(id, mia);
    await salir(ajena, suya);
    const de = sql`WHERE reserva_id = ${id}`;
    const SOLA = /la salida se registra o se deshace sola/;
    expect(await comoApp(sql`UPDATE estadias SET salida = ${dia(3)} ${de}`)).toMatch(SOLA);
    expect(await comoApp(sql`UPDATE estadias SET salida_id = ${suya} ${de}`)).toMatch(SOLA);
    expect(
      await comoApp(sql`UPDATE estadias SET salida_id = NULL, llegada_id = NULL ${de}`),
    ).toMatch(SOLA);
    expect(await volver(id, mia)).toBe('ok');
    expect(await comoApp(sql`UPDATE estadias SET salida_id = ${suya} ${de}`)).toMatch(
      /estadias_salida_registrada/,
    );
    expect(await comoApp(sql`UPDATE salidas SET reserva_id = ${ajena} WHERE id = ${mia}`)).toMatch(
      /permission denied/,
    );
    expect(await comoApp(sql`DELETE FROM salidas WHERE id = ${mia}`)).toMatch(/permission denied/);
  });
});
