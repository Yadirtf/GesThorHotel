import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { estados } from './apoyo-habitaciones';
import { porTurnos } from './apoyo-planes';
import type { Llamar } from './apoyo-invitaciones';
import { companiaDeReserva } from './apoyo-reserva-compania';
import {
  choque,
  cruces,
  despedir,
  enVenta,
  pedido,
  piezas,
  recepcionistas,
  reservar,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** La empresa de una reserva a la vez (#92): reintentos que la cambian, dobles envíos y archivarla mientras se vende. */
const { hotelA } = inject('entorno');
let alguien: () => Llamar;
let admin: Llamar;
let tipo: TipoSembrado;
let companias: CompaniaPedida[];

usarIpsDesde(18688);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 20);
  alguien = porTurnos(await recepcionistas(8));
  admin = await como('administrador');
  companias = [];
  for (let i = 0; i < 4; i += 1) companias.push(await conCompania(admin));
});
afterAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  await despedir();
});
/** Cada venta completa tiene sus dos noches, una estadía y un evento, y nadie comparte habitación. */
async function integra(): Promise<void> {
  expect(await cruces()).toBe(0);
  for (const p of await piezas(hotelA.empresaId))
    expect([p.noches, p.estadias, p.eventos], p.id).toEqual([2, 1, 1]);
}

describe('repetir el pedido', () => {
  it('con otra, sin ella, inventada o archivada: 409 y sigue la primera', async () => {
    const [una, otra] = companias as [CompaniaPedida, CompaniaPedida];
    const vieja = await conCompania(admin);
    const { p, r } = await vendida(alguien(), tipo.tipoId, { companiaId: una.companiaId });
    sinFuga(await admin('POST', archivar(vieja.companiaId)), 204, 'archivar');
    await sinVender(async () => {
      const rs = [];
      for (const companiaId of [otra.companiaId, null, undefined, vieja.companiaId, tipo.tipoId])
        rs.push(await reservar(alguien(), { ...p, companiaId }));
      for (const x of rs) {
        choque(x, 'reserva.id_en_uso');
        expect(x.texto).not.toContain(String(una.razonSocial));
      }
      expect((await reservar(alguien(), p)).json).toEqual(r.json);
    });
    expect(await companiaDeReserva(p.reservaId)).toEqual([una.companiaId]);
  });

  it('a una vendida sin empresa no se le agrega', async () => {
    const { p } = await vendida(alguien(), tipo.tipoId);
    await sinVender(async () => {
      const { companiaId } = companias[0]!;
      choque(await reservar(alguien(), { ...p, companiaId }), 'reserva.id_en_uso');
    });
  });
});

describe('a la vez', () => {
  it('el mismo reservaId con cuatro empresas: gana una y la respuesta es la guardada', async () => {
    for (let i = 0; i < 5; i += 1) {
      const p = pedido(tipo.tipoId, { entrada: dia(20 + 3 * i), salida: dia(22 + 3 * i) });
      const rs = await Promise.all(
        companias.map(({ companiaId }) => reservar(alguien(), { ...p, companiaId })),
      );
      expect(estados(rs)).toEqual({ 201: 1, 409: 3 });
      const cual = companias[rs.findIndex((r) => r.estado === 201)]!;
      expect(rs.find((r) => r.estado === 201)!.json?.compania).toBe(cual.razonSocial);
      expect(await companiaDeReserva(p.reservaId)).toEqual([cual.companiaId]);
    }
    await integra();
  });

  it('el mismo pedido seis veces: una venta y seis respuestas iguales', async () => {
    const p = pedido(tipo.tipoId, { companiaId: companias[1]!.companiaId });
    const rs = await Promise.all(Array.from({ length: 6 }, () => reservar(alguien(), p)));
    expect(estados(rs)).toEqual({ 201: 6 });
    for (const r of rs) expect(r.json).toEqual(rs[0]!.json);
    await integra();
  });

  it('archivarla mientras se vende: se vende con ella o no se vende, nunca sin decirlo ni con un 500', async () => {
    const vistos = new Set<number>();
    for (let i = 0; i < 12; i += 1) {
      const c = await conCompania(admin);
      const p = pedido(tipo.tipoId, {
        ...{ entrada: dia(40 + 3 * i), salida: dia(42 + 3 * i), companiaId: c.companiaId },
      });
      const [r, a] = await Promise.all([
        esperar(i % 2 ? 0 : i).then(() => reservar(alguien(), p)),
        esperar(i % 2 ? i : 0).then(() => admin('POST', archivar(c.companiaId))),
      ]);
      vistos.add(r.estado);
      sinFuga(a, 204, 'archivar');
      if (r.estado === 201) {
        expect(r.json?.compania).toBe(c.razonSocial);
        expect(await companiaDeReserva(p.reservaId)).toEqual([c.companiaId]);
        expect((await reservar(alguien(), p)).json).toEqual(r.json);
      } else {
        choque(r, 'reserva.compania_no_disponible');
        expect(await companiaDeReserva(p.reservaId)).toEqual([]);
      }
      // Ya archivada, nadie más la usa.
      const despues = pedido(tipo.tipoId, { companiaId: c.companiaId });
      choque(await reservar(alguien(), despues), 'reserva.compania_no_disponible');
    }
    // Si nunca coinciden, la carrera no probó nada.
    expect([...vistos].sort()).toEqual([201, 409]);
    await integra();
  });
});
