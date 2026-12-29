import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cuerpo, descuadradas, mover } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { marcar } from './apoyo-estados';
import { saldoDe, turnos } from './apoyo-folios';
import { estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { deshacer, limpias, llegar, pedido, anotado as llegadaDe } from './apoyo-llegadas';
import { cruces, despedir, type Empleado, recepcionistas, vendida } from './apoyo-reservas';
import {
  anotado,
  niega,
  quienesSalen,
  type QuienesSalen,
  salio,
  salir,
  sinFuga,
  volver,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** El check-out contra otro check-out y contra lo que cambia la reserva (#102). */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let h: QuienesSalen;
const alguien = turnos(() => personal);

usarIpsDesde(43264);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  h = await quienesSalen(dueno, 50);
  personal = await recepcionistas(12);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('contra otro check-out', () => {
  it('doce iguales: uno anotado; doce distintos: gana uno; doce deshacer: uno', async () => {
    const [a, b] = [await h.pagada(alguien()), await h.pagada(alguien())];
    const mismo = randomUUID();
    const iguales = await Promise.all(personal.map((e) => salir(e.llamar, a.id, mismo)));
    expect(estados(iguales)).toEqual({ 200: 12 });
    const distintos = await Promise.all(personal.map((e) => salir(e.llamar, b.id)));
    expect(estados(distintos)).toEqual({ 200: 1, 409: 11 });
    for (const r of distintos.filter((x) => x.estado === 409))
      niega(r, 409, 'salida.ya_registrada');
    for (const { id } of [a, b])
      expect(await anotado(id)).toMatchObject({ salidas: 1, eventos: ['estadia-cerrada'] });
    const vueltas = await Promise.all(personal.map((e) => volver(e.llamar, a.id, mismo)));
    expect(estados(vueltas)).toEqual({ 200: 12 });
    expect((await anotado(a.id)).eventos).toEqual(['estadia-cerrada', 'salida-deshecha']);
  });

  it('el mismo id en dos reservas o en dos sedes a la vez: solo una lo usa', async () => {
    const [playa] = await recepcionistas(1, 'hotelA', hotelA.sedeSinRol);
    const alla = await quienesSalen(await como('dueno', 'hotelA', hotelA.sedeSinRol), 4);
    for (let i = 0; i < 6; i += 1) {
      const [quien, donde] = i < 4 ? [playa!.llamar, alla] : [alguien(), h];
      const [aqui, otra] = [await h.pagada(alguien()), await donde.pagada(quien)];
      const s = randomUUID();
      const rs = await Promise.all([salir(alguien(), aqui.id, s), salir(quien, otra.id, s)]);
      expect(estados(rs)).toEqual({ 200: 1, 409: 1 });
      niega(
        rs.find((r) => r.estado === 409)!,
        409,
        'salida.id_en_uso',
      );
    }
  });

  it('deshacer una mientras se hace otra: nunca se deshace la nueva', async () => {
    const { id } = await h.pagada(alguien());
    let vieja = await salio(alguien(), id);
    for (let i = 0; i < 6; i += 1) {
      const nueva = randomUUID();
      const [a, s, b] = await Promise.all([
        volver(alguien(), id, vieja),
        esperar(i).then(() => salir(alguien(), id, nueva)),
        esperar(i * 2).then(() => volver(alguien(), id, vieja)),
      ]);
      sinFuga(a.estado === 200 ? a : b, 200, 'deshacer');
      if (s.estado === 200) vieja = nueva;
      else {
        niega(s, 409, 'salida.ya_registrada');
        vieja = await salio(alguien(), id);
      }
      expect((await anotado(id)).vigente).toBe(vieja);
    }
  });
});

describe('contra la reserva', () => {
  it('deshacer el check-in o alargar: uno de los dos, nunca fuera sin haber llegado ni debiendo', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { id, habitacionId, llegadaId } = await h.pagada(alguien());
      const alargar = cuerpo(habitacionId, [-1, 1], { versionVista: 2, totalVisto: '240000.00' });
      const [sale, otro] = await Promise.all([
        esperar(i % 3).then(() => salir(alguien(), id)),
        esperar(i % 4).then(() =>
          i % 2 ? deshacer(alguien(), id, llegadaId) : mover(alguien(), id, alargar),
        ),
      ]);
      expect([sale.estado, otro.estado].sort(), `${sale.texto} ${otro.texto}`).toEqual([200, 409]);
      if (sale.estado === 200) {
        // Si la miró antes, solo sabe que cambió.
        expect(['reserva.ya_salio', 'reserva.cambio_entretanto']).toContain(otro.json?.codigo);
        expect(await saldoDe(alguien(), id)).toBe('0.00');
      } else niega(sale, 409, i % 2 ? 'salida.sin_llegada' : 'salida.antes_de_tiempo');
    }
    expect([await cruces(), await descuadradas()]).toEqual([0, 0]);
  });

  it('deshacerlo contra la llegada del siguiente: nunca los dos adentro', async () => {
    for (let i = 0; i < 10; i += 1) {
      const { id, habitacionId } = await h.pagada(alguien());
      const sigue = { habitacionId, entrada: dia(0), salida: dia(2) };
      const { p } = await vendida(alguien(), h.tipoId, sigue);
      const salidaId = await salio(alguien(), id);
      await limpias([habitacionId]);
      const [regresa, llega] = await Promise.all([
        esperar(i % 3).then(() => volver(alguien(), id, salidaId)),
        esperar(i % 4).then(() => llegar(alguien(), p.reservaId, pedido())),
      ]);
      expect([regresa.estado, llega.estado].sort(), llega.texto).toEqual([200, 409]);
      const [uno, otro] = [await anotado(id), await llegadaDe(p.reservaId)];
      expect([uno.vigente === null, otro.vigente !== null].filter(Boolean)).toHaveLength(1);
      if (llega.estado === 200) {
        niega(regresa, 409, 'salida.habitacion_ocupada');
        expect(uno.estado).toBe('limpia');
      } else {
        expect(llega.json?.codigo).toBe('llegada.habitacion_no_lista');
        expect(uno.estado).toBe('sucia');
      }
    }
  });

  it('mientras alguien la marca limpia: el check-out siempre la deja sucia', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { id, habitacionId } = await h.pagada(alguien());
      const [sale, marcada] = await Promise.all([
        esperar(i % 3).then(() => salir(alguien(), id)),
        esperar(i % 4).then(() => marcar(dueno, habitacionId, 'inspeccionada', 'limpia')),
      ]);
      sinFuga(sale, 200, 'salir');
      expect([204, 409], marcada.texto).toContain(marcada.estado);
      expect((await anotado(id)).estado).toBe('sucia');
    }
  });
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)|"estado":500/);
});
