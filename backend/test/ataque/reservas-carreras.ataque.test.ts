import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga, tipoCon } from './apoyo-disponibilidad';
import { consultar, estados, HABITACIONES, registroDesde, TIPOS } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, revocar, sembrarFicha } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { POLITICAS, politica } from './apoyo-politicas';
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
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles, SEDES } from './apoyo-sedes';
import { precios, TARIFAS } from './apoyo-tarifas';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Vender mientras alguien cambia lo que se vende (#80): la sede, el tipo, la habitación, el precio o el permiso. */
const { hotelA } = inject('entorno');
const playaId = hotelA.sedeSinRol;
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let enPlaya: Empleado[];
let turno = 0;

usarIpsDesde(210);
beforeAll(async () => {
  await limpiarHuespedes();
  await restaurarHoteles();
  dueno = await como('dueno');
  personal = await recepcionistas(8);
  enPlaya = await recepcionistas(2, 'hotelA', playaId);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
  await limpiarHuespedes();
});

const vender = (tipoId: string, cambios = {}, quienes = personal): Promise<Respuesta> =>
  reservar(quienes[(turno += 1) % quienes.length]!.llamar, pedido(tipoId, cambios));
/**
 * Las dos a la vez, corriendo la otra dos milisegundos más en cada vuelta: vender lee antes de escribir y, si las dos
 * salieran juntas, siempre perdería.
 */
const carrera = (
  i: number,
  venta: () => Promise<Respuesta>,
  otra: () => Promise<Respuesta>,
): Promise<[Respuesta, Respuesta]> => Promise.all([venta(), esperar(i * 2).then(otra)]);

describe('vender mientras se apaga o se elimina', () => {
  it('desactivar la sede: nunca queda inactiva y con noches vendidas', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { tipoId } = await enVenta(await como('dueno', 'hotelA', playaId), 1);
      const [venta, apagar] = await carrera(
        i,
        () => vender(tipoId, {}, enPlaya),
        () => dueno('POST', `${SEDES}/${playaId}/desactivar`),
      );
      const [r] = await consultar<{ mal: boolean }>(
        `SELECT s.estado = 'inactiva' AND EXISTS (SELECT 1 FROM estadias e WHERE e.sede_id = s.id) AS mal
           FROM sedes s WHERE s.id = $1`,
        [playaId],
      );
      expect(r!.mal, `${venta.texto} / ${apagar.texto}`).toBe(false);
      if (venta.estado === 201) choque(apagar, 'sede.con_reservas');
      else {
        expect(apagar.estado).toBe(204);
        expect([403, 409], venta.texto).toContain(venta.estado);
      }
      await restaurarHoteles();
    }
  });

  it('eliminar el tipo y su habitación: o se vendió y siguen, o ya no están', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { tipoId, ids } = await enVenta(dueno, 1);
      const [venta, [habitacion, tipo]] = await Promise.all([
        vender(tipoId),
        esperar(i * 2).then(async (): Promise<[Respuesta, Respuesta]> => [
          await dueno('DELETE', `${HABITACIONES}/${ids[0]}`),
          await dueno('DELETE', `${TIPOS}/${tipoId}`),
        ]),
      ]);
      const muestra = [venta, habitacion, tipo].map((r) => r.texto).join(' / ');
      if (venta.estado === 201) {
        expect([habitacion.estado, tipo.estado], muestra).toEqual([409, 409]);
      } else expect([409, 404], muestra).toContain(venta.estado);
    }
  });

  it('un tipo vendido sin habitaciones: diez intentos de eliminarlo a la vez que otra venta, 409', async () => {
    const { tipoId, ids } = await enVenta(dueno, 1);
    await vendida(personal[0]!.llamar, tipoId);
    const otro = await tipoCon(dueno, 1);
    const mover = await dueno('PATCH', `${HABITACIONES}/${ids[0]}`, { tipoId: otro.tipoId });
    sinFuga(mover, 200, 'mover');
    await consultar('DELETE FROM tarifas_base WHERE tipo_id = $1', [tipoId]);
    const rs = await Promise.all(
      Array.from({ length: 10 }, () => dueno('DELETE', `${TIPOS}/${tipoId}`)),
    );
    for (const r of rs) choque(r, 'tipo_habitacion.con_reservas');
  });

  it('desactivar la habitación: nunca queda inactiva y vendida', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { tipoId, ids } = await enVenta(dueno, 1);
      const [venta, apagar] = await carrera(
        i,
        () => vender(tipoId),
        () => dueno('POST', `${HABITACIONES}/${ids[0]}/desactivar`),
      );
      const pareja = [venta.estado, apagar.estado];
      expect(
        [
          [201, 409],
          [409, 204],
        ],
        `${venta.texto} ${apagar.texto}`,
      ).toContainEqual(pareja);
    }
  });
});

describe('vender mientras cambia lo prometido', () => {
  it('el precio: lo cobrado siempre es lo que se dijo', async () => {
    const { tipoId } = await enVenta(dueno, 20);
    for (let i = 0; i < 12; i += 1) {
      const nuevo = i % 2 ? '120000' : '150000';
      const [venta] = await carrera(
        i,
        () => vender(tipoId),
        () => dueno('PATCH', TARIFAS, { precios: precios(tipoId, nuevo) }),
      );
      if (venta.estado === 201) expect(venta.json?.total).toBe('240000.00');
      else choque(venta, 'reserva.precio_cambio');
    }
    const raras = await consultar(
      `SELECT reserva_id FROM noches_reserva n JOIN reservas r ON r.id = n.reserva_id
        WHERE r.tipo_id = $1 GROUP BY 1 HAVING sum(precio) <> 240000`,
      [tipoId],
    );
    expect(raras).toEqual([]);
  });

  it('las políticas: cada venta queda con una versión que existe y las dos se guardan', async () => {
    const { tipoId } = await enVenta(dueno, 10);
    const { version } = (await dueno('GET', POLITICAS)).json as { version: number };
    const rs = await Promise.all([
      dueno('PUT', POLITICAS, politica({ horaEntrada: '14:00', version })),
      ...Array.from({ length: 10 }, () => vender(tipoId)),
    ]);
    // Si una venta fijó antes la política por defecto, guardar la nueva puede pedir que se vuelva a leer.
    expect([200, 409], rs[0].texto).toContain(rs[0].estado);
    expect(estados(rs.slice(1))).toEqual({ 201: 10 });
  });

  it('el huésped retira su autorización: después de confirmado no se vende con sus datos', async () => {
    const leido = await ponerContacto('hotelA');
    const { tipoId } = await enVenta(dueno, 10);
    for (let i = 0; i < 6; i += 1) {
      const { huespedId } = await sembrarFicha('hotelA', leido);
      const [venta, retiro] = await carrera(
        i,
        () => vender(tipoId, { huespedId }),
        () => revocar(dueno, huespedId),
      );
      sinFuga(retiro, 200, 'revocar');
      expect([201, 409], venta.texto).toContain(venta.estado);
      choque(await vender(tipoId, { huespedId }), 'reserva.huesped_no_disponible');
    }
  });

  it('quitarle el rol a quien vende: lo siguiente que pida da 403', async () => {
    const { tipoId } = await enVenta(dueno, 2);
    const [luis] = await recepcionistas(1);
    await vendida(luis!.llamar, tipoId);
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis!.miembroId]);
    const otra = pedido(tipoId, { reservaId: randomUUID(), entrada: dia(80), salida: dia(82) });
    sinFuga(await reservar(luis!.llamar, otra), 403, 'sin rol');
  });
});

it('ninguna carrera dejó ventas a medias, cruces ni errores del servidor', async () => {
  for (const r of await piezas(hotelA.empresaId))
    expect(r).toMatchObject({ noches: 2, estadias: 1, eventos: 1 });
  expect(await cruces()).toBe(0);
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
