import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { dejar } from './apoyo-estados';
import { consultar, estados, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import { iguales } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  choque,
  cruces,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  piezas,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Reservar la habitación que se tocó en el calendario (#85): esa o ninguna. */
const { hotelA } = inject('entorno');
const OCUPADA = 'reserva.habitacion_ocupada';
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let turno = 0;
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;

/** La habitación que de verdad quedó con esa reserva. */
const habitacionDe = async (reservaId: string): Promise<string | undefined> =>
  (
    await consultar<{ id: string }>(
      'SELECT habitacion_id AS id FROM estadias WHERE reserva_id = $1',
      [reservaId],
    )
  )[0]?.id;

usarIpsDesde(1280);
beforeAll(async () => {
  await restaurarHoteles();
  dueno = await como('dueno');
  personal = await recepcionistas(8);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('esa o ninguna', () => {
  it('queda en la elegida, no en la primera; ocupada, 409 aunque haya otras libres', async () => {
    const { tipoId, ids } = await enVenta(dueno, 3);
    const { p } = await vendida(alguien(), tipoId, { habitacionId: ids[2] });
    expect(await habitacionDe(p.reservaId)).toBe(ids[2]);
    await sinVender(async () => {
      for (const [entrada, salida] of [
        [10, 12],
        [9, 11],
        [11, 13],
      ] as const) {
        const cambios = { habitacionId: ids[2], entrada: dia(entrada), salida: dia(salida) };
        choque(await reservar(alguien(), pedido(tipoId, cambios)), OCUPADA);
      }
    });
    const seguida = { habitacionId: ids[2], entrada: dia(12), salida: dia(14) };
    await vendida(alguien(), tipoId, seguida);
  });

  it('de otro tipo, otra sede, otra empresa, desactivada o inventada: la misma respuesta', async () => {
    const mio = await enVenta(dueno, 2);
    const caro = await enVenta(dueno, 1);
    const playa = await enVenta(await como('dueno', 'hotelA', hotelA.sedeSinRol), 1);
    const ajeno = await enVenta(await como('dueno', 'hotelB'), 1);
    const fuera = mio.ids[1]!;
    const baja = await dueno('POST', `${HABITACIONES}/${fuera}/desactivar`);
    expect(baja.estado, baja.texto).toBe(204);
    await sinVender(async () => {
      const con = (habitacionId: string) =>
        reservar(alguien(), pedido(mio.tipoId, { habitacionId }));
      const inventada = await con(randomUUID());
      choque(inventada, OCUPADA);
      for (const id of [caro.ids[0]!, playa.ids[0]!, ajeno.ids[0]!, fuera, mio.tipoId])
        iguales(await con(id), inventada, id);
    });
  });

  it('fuera de servicio: hoy no se vende; para otras noches sí', async () => {
    const { tipoId, ids } = await enVenta(dueno, 2);
    await dejar(dueno, ids[0]!, 'fuera-de-servicio');
    const hoy = { habitacionId: ids[0], entrada: dia(0), salida: dia(2) };
    choque(await reservar(alguien(), pedido(tipoId, hoy)), OCUPADA);
    const { p } = await vendida(alguien(), tipoId, { habitacionId: ids[0] });
    expect(await habitacionDe(p.reservaId)).toBe(ids[0]);
  });
});

describe('carreras', () => {
  it('30 ventas a la vez por la misma habitación: una sola; las demás 409 o cola llena', async () => {
    const { tipoId, ids } = await enVenta(dueno, 4);
    const rs = await Promise.all(
      Array.from({ length: 30 }, () =>
        reservar(alguien(), pedido(tipoId, { habitacionId: ids[1] })),
      ),
    );
    expect(estados(rs)[201]).toBe(1);
    for (const r of rs.filter(({ estado }) => estado !== 201)) {
      // 503 es la cola llena (#80): reintentable y sin efecto.
      if (r.estado === 503) expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
      else choque(r, OCUPADA);
    }
    const vendidas = await consultar('SELECT 1 FROM reservas WHERE tipo_id = $1', [tipoId]);
    expect(vendidas).toHaveLength(1);
  });

  it('elegidas y sin elegir a la vez: cada elegida queda en la suya y nada se cruza', async () => {
    const { tipoId, ids } = await enVenta(dueno, 4);
    const pedidos = Array.from({ length: 16 }, (_, i) =>
      pedido(tipoId, { habitacionId: i % 2 ? ids[(i >> 1) % 4]! : null }),
    );
    const rs = await Promise.all(pedidos.map((p) => reservar(alguien(), p)));
    expect(estados(rs)).toEqual({ 201: 4, 409: 12 });
    for (const [i, r] of rs.entries()) {
      const { reservaId, ...p } = pedidos[i]! as {
        reservaId: string;
        habitacionId?: string | null;
      };
      if (r.estado === 201 && p.habitacionId)
        expect(await habitacionDe(reservaId)).toBe(p.habitacionId);
    }
  });

  it('se desactiva mientras se vende: nunca queda vendida e inactiva', async () => {
    for (let i = 0; i < 10; i += 1) {
      const { tipoId, ids } = await enVenta(dueno, 2);
      const [venta, baja] = await Promise.all([
        reservar(alguien(), pedido(tipoId, { habitacionId: ids[0] })),
        esperar(i * 2).then(() => dueno('POST', `${HABITACIONES}/${ids[0]}/desactivar`)),
      ]);
      const pareja = [venta.estado, baja.estado];
      expect([[201, 409], [409, 204]], `${venta.texto} ${baja.texto}`).toContainEqual(pareja); // prettier-ignore
    }
  });
});

describe('reintentos', () => {
  it('el mismo pedido, repetido a la vez, vende una; y sigue sirviendo aunque ya esté ocupada', async () => {
    const { tipoId, ids } = await enVenta(dueno, 2);
    const p = pedido(tipoId, { habitacionId: ids[1] });
    const rs = await Promise.all(Array.from({ length: 6 }, () => reservar(alguien(), p)));
    expect(estados(rs)).toEqual({ 201: 6 });
    expect(new Set(rs.map((r) => r.json?.numero)).size).toBe(1);
  });

  it('el mismo identificador con otra habitación no dice que la reservó', async () => {
    const { tipoId, ids } = await enVenta(dueno, 2);
    const { p } = await vendida(alguien(), tipoId, { habitacionId: ids[0] });
    const r = await reservar(alguien(), { ...p, habitacionId: ids[1] });
    expect(await habitacionDe(p.reservaId)).toBe(ids[0]);
    choque(r, 'reserva.id_en_uso');
  });

  it('no sirve para averiguar si un identificador ajeno existe', async () => {
    const b = await enVenta(await como('dueno', 'hotelB'), 1);
    const ajena = await vendida(await como('dueno', 'hotelB'), b.tipoId);
    const { tipoId, ids } = await enVenta(dueno, 1);
    const { reservaId } = ajena.p;
    const r = await reservar(alguien(), pedido(tipoId, { reservaId, habitacionId: ids[0] }));
    sinFuga(r, 201, 'mismo id en otra empresa');
    expect(r.texto).not.toContain(b.nombre);
  });
});

describe('se ocupa entre mirar y vender', () => {
  it('la que se veía libre ya no lo está: 409, y la lista no trae una reserva a medias', async () => {
    const { tipoId, ids } = await enVenta(dueno, 2);
    const vista = await alguien()('GET', `/api/v1/calendario?desde=${dia(10)}&noches=2`);
    expect(vista.texto).toContain(ids[0]);
    await vendida(alguien(), tipoId, { habitacionId: ids[0] });
    const p = pedido(tipoId, { habitacionId: ids[0] });
    choque(await reservar(alguien(), p), OCUPADA);
    expect(await habitacionDe(p.reservaId)).toBeUndefined();
    expect((await alguien()('GET', RESERVAS)).texto).not.toContain(p.reservaId);
  });
});

it('nada quedó cruzado, a medias ni con errores del servidor', async () => {
  expect(await cruces()).toBe(0);
  const completas = await piezas(hotelA.empresaId);
  expect(completas.filter((r) => r.estadias !== 1)).toEqual([]);
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
