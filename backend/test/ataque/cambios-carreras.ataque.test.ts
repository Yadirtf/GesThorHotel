import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  atacadas,
  cancelar,
  correr,
  cuerpo,
  descuadradas,
  FUGA_CAMBIOS,
  guardada,
  limpiar,
  mover,
  niega,
  sinFuga,
} from './apoyo-cambios';
import { dia, sinFuga as sinNada } from './apoyo-disponibilidad';
import { consultar, estados, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  cruces,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  vendida,
} from './apoyo-reservas';
import { como, SEDES } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Mover a la vez que otro mueve, vende, cancela o apaga (#85): nunca dos por noche, ni un interbloqueo. */
const playaId = inject('entorno').hotelA.sedeSinRol;
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let enPlaya: Empleado[];
let turno = 0;

usarIpsDesde(2304);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  personal = await recepcionistas(12);
  enPlaya = await recepcionistas(3, 'hotelA', playaId);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});
const alguien = (de = personal): Llamar => de[(turno += 1) % de.length]!.llamar;
const vender = async (tipoId: string, habitacionId: string, cambios = {}, de = personal) =>
  (await vendida(alguien(de), tipoId, { habitacionId, ...cambios })).p.reservaId;
const enOrden = async () => expect([await cruces(), await descuadradas()]).toEqual([0, 0]);

describe('mover contra mover', () => {
  it('doce iguales: todas 200, un solo cambio y un solo evento', async () => {
    const { tipoId, ids } = await enVenta(dueno, 2);
    const id = await vender(tipoId, ids[0]!);
    const pedida = cuerpo(ids[1]!, [11, 13], { totalVisto: '240000.00' });
    const rs = await Promise.all(Array.from({ length: 12 }, () => mover(alguien(), id, pedida)));
    expect(estados(rs)).toEqual({ 200: 12 });
    for (const r of rs) expect(r.json).toEqual(rs[0]!.json);
    expect(await guardada(id)).toMatchObject({ version: 2, eventos: 1, total: '240000.00' });
  });

  it('a sitios y fechas distintos con la misma versión: gana uno', async () => {
    const { tipoId, ids } = await enVenta(dueno, 5);
    for (let i = 0; i < 5; i += 1) {
      const id = await vender(tipoId, ids[0]!, {
        entrada: dia(20 + i * 9),
        salida: dia(22 + i * 9),
      });
      const rs = await Promise.all(
        [1, 2, 3, 4].flatMap((h) =>
          [0, 1].map((corre) =>
            mover(
              alguien(),
              id,
              cuerpo(ids[h]!, [20 + i * 9 + corre, 22 + i * 9 + corre], {
                totalVisto: '240000.00',
              }),
            ),
          ),
        ),
      );
      expect(estados(rs)).toEqual({ 200: 1, 409: 7 });
      for (const r of rs.filter((x) => x.estado === 409)) niega(r, 'reserva.cambio_entretanto');
      expect(await guardada(id)).toMatchObject({ version: 2, eventos: 1 });
    }
    await enOrden();
  });

  it('intercambio cruzado y rueda de tres: ninguna se encima ni se interbloquean', async () => {
    const { tipoId, ids } = await enVenta(dueno, 3);
    const reservas = [];
    for (const h of ids) reservas.push(await vender(tipoId, h));
    for (let i = 0; i < 6; i += 1) {
      const rs = await Promise.all(
        reservas.flatMap((id, j) =>
          [1, 2].map((k) => mover(alguien(), id, cuerpo(ids[(j + k) % 3]!))),
        ),
      );
      for (const r of rs) niega(r, 'reserva.habitacion_ocupada');
    }
    // Cruzado de fechas en la misma habitación: tampoco.
    const id = await vender(tipoId, ids[0]!, { entrada: dia(12), salida: dia(14) });
    const rs = await Promise.all([
      mover(alguien(), id, cuerpo(ids[0]!, [10, 12], { totalVisto: '240000.00' })),
      mover(alguien(), reservas[0]!, cuerpo(ids[0]!, [12, 14], { totalVisto: '240000.00' })),
    ]);
    for (const r of rs) niega(r, 'reserva.habitacion_ocupada');
    await enOrden();
  });
});

describe('mover contra lo demás', () => {
  it('vender la última libre: solo uno la obtiene', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { tipoId, ids } = await enVenta(dueno, 2);
      const id = await vender(tipoId, ids[0]!, { entrada: dia(20), salida: dia(22) });
      const [movida, ...ventas] = await Promise.all([
        esperar(i).then(() =>
          mover(alguien(), id, cuerpo(ids[1]!, [10, 12], { totalVisto: '240000.00' })),
        ),
        ...[0, 1, 2, 3].map(() => reservar(alguien(), pedido(tipoId, { habitacionId: ids[1] }))),
      ]);
      for (const r of ventas) sinNada(r, r.estado === 201 ? 201 : 409, 'venta');
      const ganadas = [movida, ...ventas].filter((r) => r.estado < 300);
      expect(ganadas).toHaveLength(1);
      if (movida.estado !== 200) niega(movida, 'reserva.habitacion_ocupada');
    }
    await enOrden();
  });

  it('cancelar: nunca se mueve una cancelada ni revive', async () => {
    const { tipoId, ids } = await enVenta(dueno, 2);
    for (let i = 0; i < 10; i += 1) {
      const id = await vender(tipoId, ids[0]!);
      const [movida, cancelada] = await Promise.all([
        esperar(i % 4).then(() =>
          mover(alguien(), id, cuerpo(ids[1]!, [10, 13], { totalVisto: '360000.00' })),
        ),
        esperar(i % 3).then(() => cancelar(alguien(), id)),
      ]);
      sinFuga(cancelada, 200, 'cancelar');
      if (movida.estado !== 200) niega(movida, 'reserva.ya_cancelada');
      niega(await mover(alguien(), id, cuerpo(ids[0]!, [10, 12])), 'reserva.ya_cancelada');
      const { habitacion } = await guardada(id);
      expect(habitacion).toBe(movida.estado === 200 ? ids[1] : ids[0]);
    }
    await enOrden();
  });

  it('desactivar las dos habitaciones a la vez: ninguna queda inactiva y ocupada', async () => {
    for (let i = 0; i < 10; i += 1) {
      const { tipoId, ids } = await enVenta(dueno, 2);
      const id = await vender(tipoId, ids[0]!);
      const rs = await Promise.all([
        esperar(i % 5).then(() => mover(alguien(), id, cuerpo(ids[1]!))),
        ...ids.map((h, j) =>
          esperar((i * (j + 1)) % 7).then(() => dueno('POST', `${HABITACIONES}/${h}/desactivar`)),
        ),
      ]);
      for (const r of rs) {
        expect([200, 204, 409], r.texto).toContain(r.estado);
        expect(r.texto).not.toMatch(FUGA_CAMBIOS);
      }
      const mal = await consultar(
        `SELECT 1 FROM habitaciones h JOIN estadias e ON e.habitacion_id = h.id
          WHERE h.estado = 'inactiva' AND e.liberada_por IS NULL AND h.empresa_id = ANY($1)`,
        [atacadas()],
      );
      expect(mal).toEqual([]);
    }
  });

  it('desactivar la sede: nunca queda inactiva con noches por venir', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { tipoId, ids } = await enVenta(await como('dueno', 'hotelA', playaId), 1);
      const [e] = enPlaya;
      const id = await vender(tipoId, ids[0]!, {}, enPlaya);
      // Sale hoy: la sede se puede apagar mientras la alargan.
      await correr(id, -1, 0);
      const [movida, apagada] = await Promise.all([
        esperar(i).then(() =>
          mover(e!.llamar, id, cuerpo(ids[0]!, [-1, 1], { totalVisto: '240000.00' })),
        ),
        esperar(i % 3).then(() => dueno('POST', `${SEDES}/${playaId}/desactivar`)),
      ]);
      expect([200, 403, 409], movida.texto).toContain(movida.estado);
      expect([204, 409], apagada.texto).toContain(apagada.estado);
      expect([movida.estado, apagada.estado]).not.toEqual([200, 204]);
      await limpiar();
    }
  });
});

it('ninguna carrera dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/));
