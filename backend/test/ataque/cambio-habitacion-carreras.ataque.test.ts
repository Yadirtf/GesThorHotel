import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apartar, pedidoBloqueo } from './apoyo-bloqueos';
import {
  enOrden,
  estadoDe,
  estancia,
  limpiasDe,
  type Limpias,
  niega,
  pasar,
  primero,
  sinFuga,
  tramo,
} from './apoyo-cambio-habitacion';
import { cuerpo, mover } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { marcar } from './apoyo-estados';
import { turnos } from './apoyo-folios';
import { estados, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { limpiasEnVenta } from './apoyo-llegadas';
import { cambio, repartir } from './apoyo-reparto';
import { despedir, type Empleado, pedido, recepcionistas, reservar } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { FALLO_DEL_SERVIDOR } from './apoyo-sin-reserva';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Cambiar de habitación contra otro cambio y contra lo que quiere la misma habitación (#103). */
const marca = registroDesde().length;
let personal: Empleado[];
let dueno: Llamar;
let h: Limpias;
const alguien = turnos(() => personal);

usarIpsDesde(48896);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  h = await limpiasDe(dueno, 100);
  personal = await recepcionistas(14);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('contra otro cambio', () => {
  it('catorce iguales: todos 200 y uno solo; catorce a habitaciones distintas: gana uno', async () => {
    const [x, y] = [await h.adentro(alguien()), await h.adentro(alguien())];
    const c = h.libre();
    const iguales = await Promise.all(personal.map((e) => pasar(e.llamar, x.id, c)));
    expect(estados(iguales)).toEqual({ 200: 14 });
    for (const r of iguales) expect(r.json).toEqual(primero(iguales).json);
    expect(await estancia(x.id)).toEqual({
      ...{ habitacion: c, desde: dia(0), dejadas: [tramo(x.a, -1, 0)], version: 3, avisos: 1 },
    });
    const varias = await Promise.all(personal.map((e) => pasar(e.llamar, y.id, h.libre())));
    expect(estados(varias)).toEqual({ 200: 1, 409: 13 });
    for (const r of varias.filter((v) => v.estado === 409))
      niega(r, 409, 'reserva.cambio_entretanto');
    expect((await estancia(y.id)).avisos).toBe(1);
  });

  it('seis huéspedes a la misma: entra uno', async () => {
    const adentro = [];
    for (let i = 0; i < 6; i += 1) adentro.push(await h.adentro(alguien()));
    const c = h.libre();
    const rs = await Promise.all(adentro.map(({ id }) => pasar(alguien(), id, c)));
    expect(estados(rs)).toEqual({ 200: 1, 409: 5 });
    for (const r of rs.filter((v) => v.estado === 409)) niega(r, 409, 'reserva.habitacion_ocupada');
    await enOrden();
  });

  it('cruzados y en círculo: ninguno se queda esperando ni comparten habitación', async () => {
    const [x, y, z] = [
      await h.adentro(alguien()),
      await h.adentro(alguien()),
      await h.adentro(alguien()),
    ];
    for (let i = 0; i < 6; i += 1) {
      const rs = await Promise.all([
        pasar(alguien(), x.id, y.a),
        pasar(alguien(), y.id, x.a),
        pasar(alguien(), y.id, z.a),
        pasar(alguien(), z.id, x.a),
      ]);
      for (const r of rs) niega(r, 409, 'reserva.habitacion_ocupada');
    }
    await enOrden();
  });
});

describe('contra quien quiere la misma habitación', () => {
  it('una venta, un grupo que la aparta o una reserva que se mueve ahí: solo uno', async () => {
    const ganan = { cambio: 0, otro: 0 };
    for (let i = 0; i < 12; i += 1) {
      const { id } = await h.adentro(alguien());
      // De un tipo con una sola: apartarlo pide justo esa.
      const t = await limpiasEnVenta(dueno, 1);
      const c = primero(t.ids);
      const futura = i % 3 === 2 ? await h.reservada(alguien(), 1, 2) : null;
      const [pasa, otro] = await Promise.all([
        esperar(i % 4).then(() => pasar(alguien(), id, c)),
        esperar((i * 7) % 5).then(() => {
          const noche = { entrada: dia(1), salida: dia(2) };
          if (futura) return mover(alguien(), futura.id, cuerpo(c, [1, 2]));
          if (i % 3) return apartar(dueno, pedidoBloqueo(t.tipoId, 1, { ...noche, hasta: dia(0) }));
          const p = { habitacionId: c, ...noche, totalVisto: '120000.00' };
          return reservar(alguien(), pedido(t.tipoId, p));
        }),
      ]);
      const [bien, mal] = pasa.estado === 200 ? [pasa, otro] : [otro, pasa];
      expect([200, 201], bien.texto).toContain(bien.estado);
      expect(mal.estado, mal.texto).toBe(409);
      if (mal === pasa) niega(mal, 409, 'reserva.habitacion_ocupada');
      ganan[pasa.estado === 200 ? 'cambio' : 'otro'] += 1;
      expect((await estancia(id)).avisos).toBe(pasa.estado === 200 ? 1 : 0);
    }
    expect(ganan.cambio + ganan.otro).toBe(12);
    await enOrden();
  });

  it('quien la ensucia, la cierra o la saca del inventario: nunca entra a una que no está lista', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { id, a } = await h.adentro(alguien());
      const c = h.libre();
      const [pasa, otro] = await Promise.all([
        esperar(i % 4).then(() => pasar(alguien(), id, c)),
        esperar((i * 7) % 5).then(() =>
          i % 3 === 0
            ? dueno('POST', `${HABITACIONES}/${c}/desactivar`)
            : marcar(dueno, c, i % 3 === 1 ? 'sucia' : 'fuera-de-servicio', 'limpia'),
        ),
      ]);
      expect([200, 409], pasa.texto).toContain(pasa.estado);
      sinFuga(pasa, pasa.estado, 'pasar');
      expect([204, 409], otro.texto).toContain(otro.estado);
      if (i % 3 === 0) expect([pasa.estado, otro.estado].sort()).not.toEqual([200, 204]);
      expect(await estadoDe(a)).toBe(pasa.estado === 200 ? 'sucia' : 'limpia');
    }
  });

  it('mientras la que deja se marca limpia o se reparte la limpieza: queda sucia y sin bloqueos', async () => {
    const [ama] = personal;
    for (let i = 0; i < 10; i += 1) {
      const { id, a } = await h.adentro(alguien());
      const c = h.libre();
      const miembro = primero(ama ? [ama] : []).miembroId;
      const [pasa, marcada, repartida] = await Promise.all([
        esperar(i % 3).then(() => pasar(alguien(), id, c)),
        esperar(i % 4).then(() => marcar(dueno, a, 'inspeccionada', 'limpia')),
        esperar(i % 5).then(() =>
          repartir(
            dueno,
            [c, a].map((x) => cambio(x, miembro)),
          ),
        ),
      ]);
      sinFuga(pasa, 200, 'pasar');
      expect([204, 409], marcada.texto).toContain(marcada.estado);
      expect(repartida.estado, repartida.texto).toBeLessThan(500);
      expect(await estadoDe(a)).toBe('sucia');
    }
  });
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FALLO_DEL_SERVIDOR);
});
