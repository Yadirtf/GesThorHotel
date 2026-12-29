import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { compartir } from '../../src/compartido/infraestructura/base-datos/compartir-transaccion';
import { ocupacionDelDiaPg } from '../../src/modulos/reservas/infraestructura/ocupacion-del-dia-pg';
import { a, cambiar, codigoDe } from './apoyo-cambios';
import { filas } from './apoyo-huespedes';
import { alojable, deshacer } from './apoyo-llegadas';
import { codigo } from './apoyo-habitaciones';
import { dia, ejecutor, hotel } from './apoyo-reservas';
import { dos, estadoDe, salir, siguiente, volver } from './apoyo-salidas';
import { abonar, alojado, irse, noches, quedo } from './apoyo-salir-antes';
import { devolver, fiada, idNuevo, pasar } from './apoyo-traslados';

/** Irse antes de lo reservado, sobre la base real y desde dos procesos (#102, ADR-0036). */
describe('irse antes de lo reservado', () => {
  it('paga la que durmió, y las demás se le venden a otro', async () => {
    const r = await alojado(-1, 3);
    expect(await irse(r.id, 1)).toBe('ok');
    expect(await quedo(r.id)).toEqual({ salida: dia(0), noches: [dia(-1)], avisos: 1 });
    await siguiente(r.habitacionId, r.habitacionId);
    expect(await salir(r.id)).toBe('salida.saldo_pendiente');
    expect(await abonar(r.id, 120_000n, 120_000n)).toBe('ok');
    expect(await salir(r.id)).toBe('ok');
    expect(await estadoDe(r.habitacionId)).toBe('sucia');
  });

  it('si pagó todo, primero se le devuelve lo que sobra', async () => {
    const r = await alojado(-1, 1);
    expect(await abonar(r.id, 240_000n, 240_000n)).toBe('ok');
    expect(await irse(r.id, 1)).toBe('ok');
    expect(await salir(r.id)).toBe('salida.saldo_a_favor');
  });

  it('si llegó hoy paga esta noche, sale hoy y se puede deshacer; mañana no la limpian por su salida', async () => {
    const r = await alojado(0, 3);
    expect(await irse(r.id, 0)).toBe('salida.cambio_la_cuenta');
    expect(await irse(r.id, 1, dia(1))).toBe('ok');
    expect(await abonar(r.id, 120_000n, 120_000n)).toBe('ok');
    const salidaId = randomUUID();
    expect(await salir(r.id, salidaId)).toBe('ok');
    expect(await volver(r.id, salidaId)).toBe('ok');
    expect(await salir(r.id)).toBe('ok');
    const manana = await ejecutor.ejecutar(contextoDe(hotel.centro), (tx) =>
      ocupacionDelDiaPg.leer(compartir(tx), dia(1)),
    );
    expect(manana.get(r.habitacionId)).toBeUndefined();
  });

  it('si fue un error, se alarga otra vez', async () => {
    const r = await alojado(-1, 2);
    expect(await irse(r.id, 1)).toBe('ok');
    const [fila] = await filas<{ version: number }>(
      'SELECT version FROM estadias WHERE reserva_id = $1',
      [r.id],
    );
    const pedido = { ...a(r.id, r.habitacionId, -1, 2), versionVista: fila!.version };
    const seQueda = (totalVisto: string | null) =>
      cambiar.ejecutar(hotel.centro, { ...pedido, totalVisto }).then(codigoDe);
    expect(await seQueda(null)).toBe('reserva.precio_cambio');
    expect(await seQueda(noches(3))).toBe('ok');
    expect((await quedo(r.id)).noches).toEqual([dia(-1), dia(0), dia(1)]);
    // El primer pedido, que llega repetido.
    expect(await irse(r.id, 1)).toBe('salida.cambio_la_cuenta');
    // Con todas sus noches, la llegada se deshace como siempre.
    expect(codigo(await deshacer(r.id, r.llegadaId))).toBe('ok');
  });

  it('lo que ya debe una empresa no baja hasta deshacerlo', async () => {
    const [r, empresa] = [await alojado(-1, 1), await fiada()];
    const trasladoId = idNuevo();
    await pasar(r.id, empresa, { trasladoId });
    expect(await irse(r.id, 1)).toBe('folio.deshacer_traslado');
    await devolver(r.id, trasladoId);
    expect(await irse(r.id, 1)).toBe('ok');
  });

  it('en otra sede no existe', async () => {
    const r = await alojado(-1, 2);
    expect(await irse(r.id, 1, dia(0), dos, hotel.playa)).toBe('folio.reserva_no_encontrada');
    expect((await quedo(r.id)).noches).toHaveLength(3);
  });
});

describe('a la vez', () => {
  it('dos veces: una sola quita noches', async () => {
    const r = await alojado(-1, 3);
    const v = await Promise.all([irse(r.id, 1), irse(r.id, 1, dia(0), dos)]);
    expect(v).toEqual(['ok', 'ok']);
    expect((await quedo(r.id)).avisos).toBe(1);
  });

  it('pasar la cuenta a la empresa: nunca queda debiendo noches que no durmió', async () => {
    const [r, empresa] = [await alojado(-1, 1), await fiada()];
    await Promise.allSettled([irse(r.id, 1, dia(0), dos), pasar(r.id, empresa)]);
    const [{ debe }] = (await filas<{ debe: string }>(
      'SELECT coalesce(sum(monto), 0)::text AS debe FROM traslados_folio WHERE reserva_id = $1',
      [r.id],
    )) as [{ debe: string }];
    const quedaron = (await quedo(r.id)).noches.length;
    expect([debe, quedaron]).toEqual(quedaron === 1 ? ['0', 1] : ['240000.00', 2]);
  });

  it('deshacer la llegada: o se le quitaron noches o no llegó, nunca las dos', async () => {
    const r = await alojado(0, 3);
    const [antes, volvio] = await Promise.all([
      irse(r.id, 1, dia(1), dos),
      deshacer(r.id, r.llegadaId).then(codigo),
    ]);
    expect([
      ['ok', 'llegada.con_noches_quitadas'],
      ['salida.sin_llegada', 'ok'],
    ]).toContainEqual([antes, volvio]);
  });
});

/** Lo que la base impide aunque la API se equivoque. */
describe('por debajo', () => {
  const poner = (reservaId: string, salida: string) =>
    filas('UPDATE estadias SET salida = $2 WHERE reserva_id = $1', [reservaId, salida]).then(
      () => 'ok',
      (e: { constraint?: string }) => e.constraint,
    );
  it('no baja de hoy ni de la primera noche', async () => {
    const [r, deHoy] = [await alojado(-1, 2), await alojado(0, 3)];
    expect(await poner(r.id, dia(-1))).toBe('estadia_con_llegada');
    expect(await poner(deHoy.id, dia(0))).toBe('estadia_con_llegada');
  });

  it('sin llegada, lo que ya empezó no se acorta', async () => {
    const r = await alojable(-1, 2);
    expect(await poner(r.id, dia(0))).toBe('estadia_pasada_no_cambia');
  });

  it('acortar y soltar la llegada en un solo paso tampoco', async () => {
    const r = await alojado(-1, 2);
    const los2 = 'UPDATE estadias SET salida = $2, llegada_id = NULL WHERE reserva_id = $1';
    await expect(filas(los2, [r.id, dia(0)])).rejects.toMatchObject({
      constraint: 'estadia_acortada',
    });
  });

  it('lo que debe una empresa no se acorta', async () => {
    const [r, empresa] = [await alojado(-1, 1), await fiada()];
    await pasar(r.id, empresa);
    expect(await poner(r.id, dia(0))).toBe('estadias_con_traslado');
  });
});
