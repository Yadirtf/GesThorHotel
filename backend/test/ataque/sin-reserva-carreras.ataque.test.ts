import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cuerpo, descuadradas, mover } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { FUGA_LLEGADAS, limpiarLlegadas, limpiasEnVenta, llegar, niega } from './apoyo-llegadas';
import {
  cruces,
  despedir,
  type Empleado,
  pedido as normal,
  recepcionistas,
  reservar,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  aMedias,
  COMPLETA,
  FALLO_DEL_SERVIDOR,
  NADA,
  pedido,
  rastro,
  recibir,
  seguidos,
} from './apoyo-sin-reserva';
import { usarIpsDesde } from './cliente';

/** Llegar sin reserva a la vez que otras ventas (#103): nunca dos en la misma ni una a medias. */
const { hotelA } = inject('entorno');
const playa = hotelA.sedeSinRol;
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let t: TipoSembrado;
let [turno, habitacion] = [0, -1];
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
const otra = (): string => t.ids[(habitacion += 1)]!;
const HOY = { entrada: dia(0), salida: dia(2) };

usarIpsDesde(46592);
beforeAll(async () => {
  await limpiarLlegadas();
  dueno = await como('dueno');
  t = await limpiasEnVenta(dueno, 45);
  personal = await recepcionistas(14);
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
});
const enOrden = async () => {
  expect([await cruces(), await descuadradas(), await aMedias()]).toEqual([0, 0, 0]);
  await seguidos(hotelA.sedeId);
};

describe('la misma habitación', () => {
  it('catorce sin reserva por una: la recibe uno y de los demás no queda nada', async () => {
    for (let i = 0; i < 3; i += 1) {
      const id = otra();
      const ps = personal.map(() => pedido(t.tipoId, id));
      const rs = await Promise.all(ps.map((p, j) => recibir(personal[j]!.llamar, p)));
      expect(estados(rs)).toEqual({ 201: 1, 409: 13 });
      for (const [j, r] of rs.entries()) {
        if (r.estado === 409) niega(r, 'reserva.habitacion_ocupada');
        expect(await rastro(ps[j]!.reservaId)).toEqual(r.estado === 201 ? COMPLETA : NADA);
      }
    }
    await enOrden();
  });

  it('contra la venta normal de esa misma, o de la última del tipo', async () => {
    for (let i = 0; i < 10; i += 1) {
      const sola = i % 2 ? await limpiasEnVenta(dueno, 1) : null;
      const [tipoId, id] = sola ? [sola.tipoId, sola.ids[0]!] : [t.tipoId, otra()];
      const p = pedido(tipoId, id);
      const v = normal(tipoId, { ...HOY, habitacionId: sola ? null : id });
      const [llega, venta] = await Promise.all([
        esperar(i % 3).then(() => recibir(alguien(), p)),
        esperar(i % 4).then(() => reservar(alguien(), v)),
      ]);
      expect([llega.estado, venta.estado].sort(), venta.texto).toEqual([201, 409]);
      if (llega.estado === 409) niega(llega, 'reserva.habitacion_ocupada');
      else niega(venta, sola ? 'disponibilidad.agotada' : 'reserva.habitacion_ocupada');
      expect(await rastro(p.reservaId)).toEqual(llega.estado === 201 ? COMPLETA : NADA);
    }
    await enOrden();
  });

  it('contra otra que se muda ahí, o que hace su check-in cambiando de habitación', async () => {
    for (let i = 0; i < 8; i += 1) {
      const [id, origen] = [otra(), otra()];
      const { p: suya } = await vendida(alguien(), t.tipoId, { ...HOY, habitacionId: origen });
      const [llega, mueve] = await Promise.all([
        recibir(alguien(), pedido(t.tipoId, id)),
        esperar(i).then(() => mover(alguien(), suya.reservaId, cuerpo(id, [0, 2]))),
      ]);
      const uno = [llega.estado === 201, mueve.estado === 200];
      expect(uno.filter(Boolean), `${llega.texto} ${mueve.texto}`).toHaveLength(1);
      if (llega.estado !== 201) niega(llega, 'reserva.habitacion_ocupada');
      else expect(mueve.estado).toBe(409);
      const luego = { versionVista: mueve.estado === 200 ? 2 : 1 };
      const r = await llegar(alguien(), suya.reservaId, {
        ...{ llegadaId: suya.reservaId, huespedId: null, yaEstaba: false },
        ...luego,
      });
      expect(r.estado, r.texto).toBe(200);
    }
    await enOrden();
  });
});

describe('muchas a la vez', () => {
  it('dos tipos y dos sedes, el mismo check-in: solo una sede lo usa y nada se traba', async () => {
    const suelo = await limpiasEnVenta(await como('dueno', 'hotelA', playa), 8);
    const alla = await recepcionistas(2, 'hotelA', playa);
    for (let i = 0; i < 8; i += 1) {
      const p = pedido(t.tipoId, otra());
      const q = pedido(suelo.tipoId, suelo.ids[i]!, i % 2 ? { reservaId: p.reservaId } : {});
      if (i % 2 === 0) q.llegadaId = p.llegadaId;
      const rs = await Promise.all([recibir(alguien(), p), recibir(alla[i % 2]!.llamar, q)]);
      expect(estados(rs), rs.map((r) => r.texto).join()).toEqual({ 201: 1, 409: 1 });
      niega(
        rs.find((r) => r.estado === 409)!,
        i % 2 ? 'reserva.id_en_uso' : 'llegada.id_en_uso',
      );
    }
    await enOrden();
    await seguidos(playa);
  });
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(FALLO_DEL_SERVIDOR);
  expect(registro).not.toMatch(FUGA_LLEGADAS);
});
