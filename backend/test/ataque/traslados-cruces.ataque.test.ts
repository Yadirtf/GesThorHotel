import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { administradoras, anular } from './apoyo-anular';
import { cancelar, condiciones, correr } from './apoyo-cambios';
import { devolucion, devolver } from './apoyo-devolver';
import { cajasAbiertas, pagar, pago, saldoDe, turnos } from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import { anotado, deshacer, llegar, pedido } from './apoyo-llegadas';
import { consumido, repartida, repartir } from './apoyo-repartos';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  debe,
  deshacerPase,
  fiada,
  hotelListo,
  type HotelListo,
  limpiarTraslados,
  pasada,
  pasar,
  sinFuga,
  sinSobras,
  traslado,
} from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Pasar la cuenta mientras otro cobra, anula, divide, cancela o deshace el check-in (#101). */
const marca = registroDesde().length;
let personal: Empleado[];
let jefas: Empleado[];
let h: HotelListo;
let empresa: string;
const alguien = turnos(() => personal);
const jefa = turnos(() => jefas);

usarIpsDesde(34816);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  h = await hotelListo(dueno, 50);
  personal = await recepcionistas(12);
  jefas = await administradoras(4);
  empresa = await fiada();
});
afterAll(async () => {
  await despedir();
  await condiciones(await como('dueno'), {});
  await limpiarTraslados();
});

const alojadaPor = () => h.conLlegada(alguien(), { companiaId: empresa });
/** Los dos a la vez, corriendo quién empieza; ninguno puede dar 500 ni contar cómo es la base. */
async function cruce(i: number, uno: () => Promise<Respuesta>, dos: () => Promise<Respuesta>) {
  const rs = await Promise.all([
    esperar(i % 2 ? 0 : i).then(uno),
    esperar(i % 2 ? i : 0).then(dos),
  ]);
  for (const r of rs) {
    expect([200, 409], r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'cruce');
  }
  return rs.map((r) => r.estado) as [number, number];
}
const deuda = async () => (await debe(empresa))[0];

describe('contra el dinero', () => {
  it('pagar: uno de los dos, nunca los dos', async () => {
    for (let i = 0; i < 6; i += 1) {
      const [{ id }, antes] = [await alojadaPor(), await deuda()];
      await cajasAbiertas(id);
      const r = await cruce(
        i,
        () => pasar(alguien(), id, traslado(empresa)),
        () => pagar(alguien(), id, pago()),
      );
      expect([...r].sort()).toEqual([200, 409]);
      expect((await deuda()) - antes).toBe(r[0] === 200 ? 240_000 : 0);
      expect(await saldoDe(alguien(), id)).toBe('0.00');
    }
  });

  it('anular el consumo: o la empresa no lo debe, o no se anula', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { id } = await alojadaPor();
      const agua = await consumido(alguien(), id);
      const r = await cruce(
        i,
        () => pasar(alguien(), id, traslado(empresa, { saldoVisto: '245000.00' })),
        () => anular(alguien(), id, 'consumos', agua),
      );
      expect([...r].sort()).toEqual([200, 409]);
      await sinSobras(alguien(), id, 'anular');
    }
  });

  it('dividir y volver a una sola cuenta: nunca queda a favor', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { id } = await alojadaPor();
      if (i > 2) await repartida(alguien(), id, 0, [null, 50, 50]);
      const saldoVisto = i > 2 ? '120000.00' : '240000.00';
      const r = await cruce(
        i,
        () => pasar(alguien(), id, traslado(empresa, { saldoVisto })),
        () => repartir(alguien(), id, i > 2 ? 1 : 0, i > 2 ? [null, 0, 100] : [null, 50, 50]),
      );
      expect([...r].sort()).toEqual([200, 409]);
      await sinSobras(alguien(), id, 'repartir');
    }
  });

  it('devolver lo que sobra mientras se deshace y se vuelve a pasar: la caja no pone de más', async () => {
    for (let i = 0; i < 4; i += 1) {
      const id = await h.reservada(alguien(), { companiaId: empresa });
      sinFuga(await pagar(alguien(), id, pago()), 200, 'pagar');
      sinFuga(await cancelar(alguien(), id, '48000.00'), 200, 'cancelar');
      const r = await cruce(
        i,
        () => pasar(alguien(), id, traslado(empresa, { saldoVisto: '48000.00' })),
        () => devolver(jefa(), id, devolucion()),
      );
      expect(r).toEqual([409, 200]);
      await sinSobras(alguien(), id, 'devolver');
    }
  });
});

describe('contra la reserva', () => {
  it('deshacer el check-in: o la debe la empresa, o vuelve a esperar', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { id, llegadaId } = await alojadaPor();
      const antes = await deuda();
      const r = await cruce(
        i,
        () => pasar(alguien(), id, traslado(empresa)),
        () => deshacer(alguien(), id, llegadaId),
      );
      expect([...r].sort()).toEqual([200, 409]);
      const pasó = r[0] === 200;
      expect((await deuda()) - antes).toBe(pasó ? 240_000 : 0);
      expect((await anotado(id)).vigente).toBe(pasó ? llegadaId : null);
    }
  });

  it('hacer el check-in, cancelar y pasar a la vez: nunca cancelada con toda la estadía pasada', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = await h.reservada(alguien(), { companiaId: empresa });
      if (i % 2) await correr(id, -1, 1);
      const antes = await deuda();
      const rs = await Promise.all([
        llegar(alguien(), id, pedido({ yaEstaba: i % 2 === 1 })),
        esperar(i % 3).then(() => pasar(alguien(), id, traslado(empresa))),
        esperar(i % 4).then(() =>
          i % 2
            ? alguien()('POST', `/api/v1/reservas/${id}/cancelacion`, {
                ...{ motivo: 'no-show', penalidadVista: '48000.00' },
              })
            : cancelar(alguien(), id, '48000.00'),
        ),
      ]);
      for (const r of rs) expect([200, 409], r.texto).toContain(r.estado);
      expect(rs[0].estado === 200 && rs[2].estado === 200).toBe(false);
      expect((await deuda()) - antes).toBe(rs[1].estado === 200 ? 240_000 : 0);
      if (rs[2].estado === 200) expect(rs[1].estado).toBe(409);
      await sinSobras(alguien(), id, 'cancelar');
    }
  });

  it('deshacer el pase y el check-in a la vez: el check-in solo se va si ya nadie la debe', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { id, llegadaId } = await alojadaPor();
      const { trasladoId } = await pasada(alguien(), id, empresa);
      const antes = await deuda();
      const [pase] = await cruce(
        i,
        () => deshacerPase(jefa(), id, trasladoId),
        () => deshacer(alguien(), id, llegadaId),
      );
      expect(pase).toBe(200);
      expect((await deuda()) - antes).toBe(-240_000);
      expect(await saldoDe(alguien(), id)).toBe('240000.00');
    }
  });
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"estado":500/);
});
