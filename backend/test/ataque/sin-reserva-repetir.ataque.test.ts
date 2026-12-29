import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  deshacer,
  entraHoy,
  FUGA_LLEGADAS,
  limpiarLlegadas,
  limpias,
  limpiasEnVenta,
  niega,
  sinFuga,
} from './apoyo-llegadas';
import { choque, despedir, type Empleado, recepcionistas, reservar } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  aMedias,
  COMPLETA,
  FALLO_DEL_SERVIDOR,
  noRecibe,
  pedido,
  rastro,
  recibido,
  recibir,
  seguidos,
  sinRecibir,
} from './apoyo-sin-reserva';
import { precios, TARIFAS } from './apoyo-tarifas';
import { usarIpsDesde } from './cliente';

/** El mismo pedido otra vez (#103): devuelve lo que quedó y nunca vende ni entrega dos veces. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let t: TipoSembrado;
let [turno, habitacion] = [0, -1];
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
const otra = (): string => t.ids[(habitacion += 1)]!;

usarIpsDesde(46336);
beforeAll(async () => {
  await limpiarLlegadas();
  dueno = await como('dueno');
  t = await limpiasEnVenta(dueno, 30);
  personal = await recepcionistas(12);
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
});

describe('en paralelo', () => {
  it('doce iguales a la vez: todos 201 con la misma, y una sola venta', async () => {
    for (let i = 0; i < 4; i += 1) {
      const p = pedido(t.tipoId, otra());
      const rs = await Promise.all(personal.map((e) => recibir(e.llamar, p)));
      expect(estados(rs)).toEqual({ 201: 12 });
      for (const r of rs) expect(r.json).toEqual(rs[0]!.json);
      expect(await rastro(p.reservaId)).toEqual(COMPLETA);
    }
  });

  it('el mismo id de reserva con check-in o habitación distintos: gana uno', async () => {
    const reservaId = randomUUID();
    const lugares = [otra(), otra()];
    const rs = await Promise.all(
      personal.map((e, i) => recibir(e.llamar, pedido(t.tipoId, lugares[i % 2]!, { reservaId }))),
    );
    expect(estados(rs)).toEqual({ 201: 1, 409: 11 });
    for (const r of rs.filter((x) => x.estado === 409)) niega(r, 'reserva.id_en_uso');
    expect(await rastro(reservaId)).toEqual(COMPLETA);
  });

  it('el mismo check-in en doce habitaciones: gana una y de las demás no queda nada', async () => {
    const llegadaId = randomUUID();
    const ps = personal.map(() => pedido(t.tipoId, otra(), { llegadaId }));
    const rs = await Promise.all(ps.map((p, i) => recibir(personal[i]!.llamar, p)));
    expect(estados(rs)).toEqual({ 201: 1, 409: 11 });
    for (const [i, r] of rs.entries()) {
      if (r.estado === 409) niega(r, 'llegada.id_en_uso');
      expect((await rastro(ps[i]!.reservaId))[0]).toBe(r.estado === 201 ? 1 : 0);
    }
    expect(await aMedias()).toBe(0);
    await seguidos(hotelA.sedeId);
  });
});

describe('más tarde', () => {
  it('aunque cambie el precio, la ensucien o se deje de vender el tipo, el reintento la recibe', async () => {
    const id = otra();
    const { p, r } = await recibido(alguien(), t.tipoId, id);
    const cambiar = { precios: precios(t.tipoId, '99000') };
    expect((await dueno('PATCH', TARIFAS, cambiar)).estado).toBe(200);
    await limpias([id], 'sucia');
    await sinRecibir(async () => {
      const otraVez = await recibir(alguien(), p);
      sinFuga(otraVez, 201, 'reintento');
      expect(otraVez.json).toEqual(r.json);
    });
    const antes = { precios: precios(t.tipoId, '120000') };
    expect((await dueno('PATCH', TARIFAS, antes)).estado).toBe(200);
  });

  it('con cualquier dato distinto: id en uso, sin decir cuál ni qué hay', async () => {
    const { p } = await recibido(alguien(), t.tipoId, otra());
    const libre = otra();
    const vecino = await limpiasEnVenta(dueno, 1);
    await sinRecibir(async () => {
      const respuestas = [];
      for (const cambio of [
        { habitacionId: libre },
        { llegadaId: randomUUID() },
        { personas: 1 },
        { salida: dia(1), totalVisto: '120000.00' },
        { totalVisto: '239999.00' },
        { huespedId: randomUUID() },
        { companiaId: randomUUID() },
        { planId: randomUUID() },
        { tipoId: vecino.tipoId },
      ]) {
        const r = await recibir(alguien(), { ...p, ...cambio });
        choque(r, 'reserva.id_en_uso', JSON.stringify(cambio));
        respuestas.push(r.texto);
      }
      expect(new Set(respuestas).size).toBe(1);
    });
  });

  it('deshecha o cancelada no revive, ni con otro check-in', async () => {
    const { p } = await recibido(alguien(), t.tipoId, otra());
    sinFuga(await deshacer(alguien(), p.reservaId, p.llegadaId), 200, 'deshacer');
    const nadaNuevo = () =>
      sinRecibir(async () => {
        niega(await recibir(alguien(), p), 'llegada.deshecha');
        const con = { ...p, llegadaId: randomUUID() };
        niega(await recibir(alguien(), con), 'reserva.id_en_uso');
        // Su check-in deshecho tampoco sirve para otra.
        const ajena = pedido(t.tipoId, t.ids.at(-1)!, { llegadaId: p.llegadaId });
        await noRecibe(alguien(), ajena, 'llegada.id_en_uso');
      });
    await nadaNuevo();
    sinFuga(await cancelar(alguien(), p.reservaId), 200, 'cancelar');
    await nadaNuevo();
  });

  it('una reserva normal no se convierte en esta, ni al revés se vende otra', async () => {
    const id = otra();
    const reservaId = await entraHoy(alguien(), t.tipoId, id);
    await sinRecibir(async () => {
      niega(await recibir(alguien(), pedido(t.tipoId, id, { reservaId })), 'reserva.id_en_uso');
    });
    const llegadaId = await alojada(alguien(), reservaId);
    const { p } = await recibido(alguien(), t.tipoId, otra());
    await sinRecibir(async () => {
      // Son la misma reserva con el mismo check-in: responder lo que hay no cambia nada.
      const misma = await recibir(alguien(), pedido(t.tipoId, id, { reservaId, llegadaId }));
      sinFuga(misma, 201, 'ya estaba así');
      const normal: Partial<typeof p> = { ...p };
      delete normal.llegadaId;
      sinFuga(await reservar(alguien(), normal), 201, 'por la otra ruta');
      choque(await reservar(alguien(), { ...normal, personas: 1 }), 'reserva.id_en_uso');
    });
  });
});

it('nada a medias y ni un error del servidor', async () => {
  expect(await aMedias()).toBe(0);
  const [r] = await consultar<{ n: number }>(
    'SELECT count(*)::int AS n FROM llegadas GROUP BY reserva_id ORDER BY 1 DESC LIMIT 1',
    [],
  );
  expect(r?.n).toBe(1);
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(FALLO_DEL_SERVIDOR);
  expect(registro).not.toMatch(FUGA_LLEGADAS);
});
