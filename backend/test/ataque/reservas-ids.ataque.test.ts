import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import {
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  revocar,
  sembrarFicha,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  choque,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { cuerpoDe } from './apoyo-tarifas';
import { usarIpsDesde } from './cliente';

/** Ids ajenos en la reserva (#80): de otra sede, de otra empresa, repetidos o de un huésped retirado. */
const { hotelA } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let centro: TipoSembrado;
let playa: TipoSembrado;
let ajeno: TipoSembrado;
let rosa: Llamar;
let luis: Llamar;
let marta: Llamar;
let enPlaya: Llamar;
let enB: Llamar;
let leidoA: Leido;
let leidoB: Leido;

usarIpsDesde(24);
beforeAll(async () => {
  await limpiarHuespedes();
  await restaurarHoteles();
  leidoA = await ponerContacto('hotelA');
  leidoB = await ponerContacto('hotelB');
  centro = await enVenta(await como('dueno'), 3);
  playa = await enVenta(await como('dueno', 'hotelA', playaId), 3);
  ajeno = await enVenta(await como('dueno', 'hotelB'), 3);
  [rosa, luis, marta] = (await recepcionistas(3)).map((e) => e.llamar) as [Llamar, Llamar, Llamar];
  enPlaya = (await recepcionistas(1, 'hotelA', playaId))[0]!.llamar;
  enB = (await recepcionistas(1, 'hotelB'))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
  await limpiarHuespedes();
});

describe('reservaId que ya existe', () => {
  it('con cualquier dato cambiado: 409 sin decir qué hay guardado, y no vende', async () => {
    const huesped = await sembrarFicha('hotelA', leidoA);
    const otro = await sembrarFicha('hotelA', leidoA);
    const tipo2 = await enVenta(await como('dueno'), 1);
    const { p } = await vendida(rosa, centro.tipoId, { huespedId: huesped.huespedId });
    await sinVender(async () => {
      for (const cambio of [
        { entrada: dia(9), totalVisto: '360000.00' },
        { salida: dia(13), totalVisto: '360000.00' },
        { entrada: dia(20), salida: dia(22) },
        { personas: 1 },
        { huespedId: null },
        { huespedId: otro.huespedId },
        { huespedId: randomUUID() },
        { tipoId: tipo2.tipoId },
        { tipoId: ajeno.tipoId },
        { totalVisto: '240000.01' },
        { totalVisto: '1000.00' },
      ])
        choque(
          await reservar(luis, { ...p, ...cambio }),
          'reserva.id_en_uso',
          JSON.stringify(cambio),
        );
    });
  });

  it('de otra sede de la empresa: 409, sin fechas, nombre, tipo ni número', async () => {
    const huesped = await sembrarFicha('hotelA', leidoA);
    const { p } = await vendida(enPlaya, playa.tipoId, { huespedId: huesped.huespedId });
    await sinVender(async () => {
      const r = await reservar(rosa, pedido(centro.tipoId, { reservaId: p.reservaId }));
      choque(r, 'reserva.id_en_uso');
      expect(r.texto).not.toMatch(/Playa|Sembrada|otra sede/);
      // El pedido exacto tampoco la devuelve: el tipo no es de esta sede.
      choque(await reservar(rosa, p), 'disponibilidad.agotada');
    });
    expect((await rosa('GET', RESERVAS)).texto).not.toContain(p.reservaId);
  });

  it('de otra empresa: se vende como si no existiera y la otra no cambia', async () => {
    const { p } = await vendida(enB, ajeno.tipoId);
    const antes = await enB('GET', RESERVAS);
    const r = await reservar(rosa, pedido(centro.tipoId, { ...p, tipoId: centro.tipoId }));
    sinFuga(r, 201, 'mismo id en otra empresa');
    expect(r.json).toMatchObject({ tipo: centro.nombre, huesped: null });
    expect((await enB('GET', RESERVAS)).json).toEqual(antes.json);
  });
});

describe('ids que no son de aquí', () => {
  it('tipo de otra sede, de otra empresa, inventado o de una habitación: el mismo 409', () =>
    sinVender(async () => {
      const ids = [playa.tipoId, ajeno.tipoId, centro.ids[0]!, hotelA.sedeId, randomUUID()];
      const rs = [];
      for (const id of ids) rs.push(await reservar(luis, pedido(id)));
      for (const r of rs) {
        choque(r, 'disponibilidad.agotada');
        expect(cuerpoDe(r)).toEqual(cuerpoDe(rs[0]!));
      }
    }));

  it('huésped de otra empresa, revocado, inventado o el id de otra cosa: el mismo 409 sin su nombre', async () => {
    const enOtra = await sembrarFicha('hotelB', leidoB);
    const retirado = await sembrarFicha('hotelA', leidoA);
    sinFuga(await revocar(await como('dueno'), retirado.huespedId), 200, 'revocar');
    await sinVender(async () => {
      const ids = [enOtra.huespedId, retirado.huespedId, randomUUID(), hotelA.miembroId];
      const rs = [];
      for (const huespedId of ids)
        rs.push(await reservar(luis, pedido(centro.tipoId, { huespedId })));
      for (const r of rs) {
        choque(r, 'reserva.huesped_no_disponible');
        expect(cuerpoDe(r)).toEqual(cuerpoDe(rs[0]!));
        expect(r.texto).not.toContain('Sembrada');
      }
    });
  });

  it('el huésped es de la empresa: se vende en cualquiera de sus sedes, y en B no sale su nombre', async () => {
    const f = await registrar(await como('dueno'), leidoA, { nombres: 'Zoraida Sintética' });
    const { r } = await vendida(enPlaya, playa.tipoId, { huespedId: f.huespedId });
    expect(r.json?.huesped).toBe('Zoraida Sintética De Prueba');
    expect((await enB('GET', RESERVAS)).texto).not.toContain('Zoraida');
    expect((await rosa('GET', RESERVAS)).texto).not.toContain('Zoraida');
  });
});

describe('huésped que retira su autorización después de reservar', () => {
  it('su reserva sigue, el reintento la devuelve y no se le puede hacer otra', async () => {
    const { huespedId } = await sembrarFicha('hotelA', leidoA);
    const nuevas = { entrada: dia(60), salida: dia(62) };
    const { p, r } = await vendida(rosa, centro.tipoId, { ...nuevas, huespedId });
    sinFuga(await revocar(await como('dueno'), huespedId), 200, 'revocar');
    expect((await reservar(rosa, p)).json).toEqual(r.json);
    await sinVender(async () => {
      const otra = pedido(centro.tipoId, { ...nuevas, huespedId });
      choque(await reservar(rosa, otra), 'reserva.huesped_no_disponible');
    });
  });
});

describe('ids escritos en mayúsculas', () => {
  it('es el mismo uuid: vende, responde igual que el reintento y no dice que no quedan', async () => {
    const { huespedId } = await sembrarFicha('hotelA', leidoA);
    const p = pedido(centro.tipoId, { entrada: dia(70), salida: dia(72), huespedId });
    const alta = (id: unknown) => String(id).toUpperCase();
    const primera = await reservar(marta, {
      ...p,
      reservaId: alta(p.reservaId),
      tipoId: alta(p.tipoId),
      huespedId: alta(p.huespedId),
    });
    sinFuga(primera, 201, 'ids en mayúsculas');
    expect(primera.json?.reservaId).toBe(p.reservaId);
    expect((await reservar(marta, p)).json).toEqual(primera.json);
  });

  it('con solo el de la reserva en mayúsculas no se vende dos veces', async () => {
    const p = pedido(centro.tipoId, { entrada: dia(74), salida: dia(76) });
    for (const reservaId of [p.reservaId.toUpperCase(), p.reservaId])
      sinFuga(await reservar(marta, { ...p, reservaId }), 201, reservaId);
    const filas = await consultar('SELECT 1 FROM reservas WHERE id = $1', [p.reservaId]);
    expect(filas).toHaveLength(1);
  });
});
