import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cuerpo, descuadradas, mover } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { cajasAbiertas, cargar, pagar, pagarSinAbrir, pago, turnos, ver } from './apoyo-folios';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { deshacer } from './apoyo-llegadas';
import { cuadra, repartir } from './apoyo-repartos';
import {
  cruces,
  despedir,
  type Empleado,
  pedido,
  recepcionistas,
  reservar,
  vendida,
} from './apoyo-reservas';
import { quienesSalen, type QuienesSalen, rutaSalida, salir, sinFuga } from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { debe, fiada, limpiarTraslados, pasar, traslado } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Irse antes contra otro igual y contra lo que cambia la reserva, su dinero o su habitación (#102, ADR-0036). */
const marca = registroDesde().length;
const TRES = { entrada: dia(-1), salida: dia(2), totalVisto: '360000.00' };
let personal: Empleado[];
let [h, otro]: QuienesSalen[] = [];
const alguien = turnos(() => personal);
const irse = (llamar: Llamar, id: string, salida = dia(0)) =>
  llamar('PUT', `${rutaSalida(id)}/anticipada`, {
    salida,
    totalVisto: '120000.00',
    versionVista: 2,
  });
const avisos = async (id: string) =>
  (
    await consultar(
      `SELECT 1 FROM plataforma.outbox WHERE tipo = 'folios.salida-anticipada' AND carga->>'reservaId' = $1`,
      [id],
    )
  ).length;
const dondeAcaba = async (id: string) =>
  (
    await consultar<{ salida: string }>(
      'SELECT salida::text FROM estadias WHERE reserva_id = $1::uuid',
      [id],
    )
  )[0]!.salida;

usarIpsDesde(45056);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  h = await quienesSalen(dueno, 50);
  otro = await quienesSalen(dueno, 40);
  personal = await recepcionistas(14);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

/** Irse antes y lo otro a la vez: ninguno falla feo, la cuenta cuadra y hay un aviso si se acortó. */
async function cruce(i: number, id: string, lo: () => Promise<Respuesta>, bien = 200) {
  await cajasAbiertas(id);
  const [antes, r] = await Promise.all([
    esperar((i % 4) * 3).then(() => irse(alguien(), id)),
    esperar(i % 3).then(lo),
  ]);
  for (const [x, si] of [[antes, 200] as const, [r, bien] as const]) {
    expect([si, 409], x.texto).toContain(x.estado);
    sinFuga(x, x.estado, 'cruce');
  }
  expect(await avisos(id)).toBe(antes.estado === 200 ? 1 : 0);
  const cuenta = await ver(alguien(), id);
  cuadra(cuenta);
  return { antes, r, saldo: cuenta.json?.saldo as string };
}
const enOrden = async () => expect([await cruces(), await descuadradas()]).toEqual([0, 0]);

describe('contra sí mismo y contra el dinero', () => {
  it('catorce iguales: todos 200 con la misma cuenta y un solo aviso', async () => {
    const { id } = await h!.debiendo(alguien(), TRES);
    const rs = await Promise.all(personal.map((e) => irse(e.llamar, id)));
    expect(estados(rs)).toEqual({ 200: 14 });
    for (const r of rs) expect(r.json).toEqual(rs[0]!.json);
    expect(await avisos(id)).toBe(1);
  });

  it('pagar todo: o se paga antes y sobra, o el pago ve que cambió', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { id } = await h!.debiendo(alguien(), TRES);
      const todo = pago({ monto: '360000.00', saldoVisto: '360000.00' });
      const { antes, r, saldo } = await cruce(i, id, () => pagarSinAbrir(alguien(), id, todo));
      sinFuga(antes, 200, 'irse');
      expect(saldo).toBe(r.estado === 200 ? '-240000.00' : '120000.00');
      if (r.estado !== 200) expect(r.json?.codigo).toBe('folio.saldo_cambio');
    }
  });

  it('pasarla a la empresa: nunca queda debiendo noches que no durmió', async () => {
    const empresa = await fiada();
    let pasadas = 0;
    for (let i = 0; i < 10; i += 1) {
      const { id } = await h!.debiendo(alguien(), { ...TRES, companiaId: empresa });
      const pase = traslado(empresa, { saldoVisto: '360000.00' });
      const { antes, r, saldo } = await cruce(i, id, () => pasar(alguien(), id, pase));
      expect([antes.estado, r.estado].sort()).toEqual([200, 409]);
      if (r.estado === 200) {
        pasadas += 1;
        expect(antes.json?.codigo).toBe('folio.deshacer_traslado');
      }
      expect(saldo).toBe(r.estado === 200 ? '0.00' : '120000.00');
    }
    expect((await debe(empresa))[0]).toBe(pasadas * 360_000);
  });

  it('un consumo o repartir la cuenta: los dos quedan y cuadra', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { id } = await h!.debiendo(alguien(), TRES);
      const { antes, r, saldo } = await cruce(i, id, () =>
        i % 2 ? cargar(alguien(), id) : repartir(alguien(), id, 0, [null, 33, 33, 34]),
      );
      expect([antes.estado, r.estado]).toEqual([200, 200]);
      expect(saldo).toBe(i % 2 ? '125000.00' : '120000.00');
    }
  });

  it('el check-out: solo sale si ya se quitaron, y nunca debiendo', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { id } = await h!.debiendo(alguien(), TRES);
      const una = pago({ monto: '120000.00', saldoVisto: '360000.00' });
      sinFuga(await pagar(alguien(), id, una), 200, 'una noche');
      const { antes, r, saldo } = await cruce(i, id, () => salir(alguien(), id));
      sinFuga(antes, 200, 'irse');
      expect(saldo).toBe('0.00');
      if (r.estado !== 200) expect(r.json?.codigo).toBe('salida.antes_de_tiempo');
    }
  });
});

describe('contra la reserva y la habitación', () => {
  it('alargarla en el calendario o deshacer la llegada', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { id, habitacionId, llegadaId } = await otro!.debiendo(alguien(), TRES);
      const alargar = cuerpo(habitacionId, [-1, 3], { versionVista: 2, totalVisto: '480000.00' });
      const { antes, r } = await cruce(i, id, () =>
        i % 2 ? deshacer(alguien(), id, llegadaId) : mover(alguien(), id, alargar),
      );
      // Cada pedido dice qué versión vio: gana el primero, y al otro se le dice que cambió.
      expect([antes.estado, r.estado].sort()).toEqual([200, 409]);
      if (r.estado !== 200) {
        const porQue = i % 2 ? 'llegada.con_noches_quitadas' : 'reserva.cambio_entretanto';
        expect(r.json?.codigo).toBe(porQue);
        expect(await dondeAcaba(id)).toBe(dia(0));
      } else {
        const porQue = i % 2 ? 'salida.sin_llegada' : 'salida.cambio_la_cuenta';
        expect(antes.json?.codigo).toBe(porQue);
        expect(await dondeAcaba(id)).toBe(i % 2 ? dia(2) : dia(3));
      }
    }
    await enOrden();
  });

  it('vender las noches que deja, o traer ahí otra reserva: nunca dos en la misma', async () => {
    const vende = { entrada: dia(0), salida: dia(2) };
    for (let i = 0; i < 12; i += 1) {
      const { id, habitacionId } = await otro!.debiendo(alguien(), TRES);
      const traer =
        i % 2
          ? (await vendida(alguien(), h!.tipoId, { entrada: dia(20), salida: dia(22) })).p
          : null;
      const lugar = cuerpo(habitacionId, [0, 2], { totalVisto: '240000.00' });
      const { antes, r } = await cruce(
        i,
        id,
        () =>
          traer
            ? mover(alguien(), traer.reservaId, lugar)
            : reservar(alguien(), pedido(otro!.tipoId, { habitacionId, ...vende })),
        traer ? 200 : 201,
      );
      sinFuga(antes, 200, 'irse');
      await enOrden();
      // Si perdió por llegar primero, después sí cabe.
      if (r.estado === 409 && !traer)
        await vendida(alguien(), otro!.tipoId, { habitacionId, ...vende });
    }
  });
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)|"estado":500/);
});
