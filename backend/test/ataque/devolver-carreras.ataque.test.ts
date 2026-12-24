import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  administradoras,
  anular,
  niega as niegaAnular,
  quitarAdministradoras,
} from './apoyo-anular';
import { cancelar, condiciones, cuerpo, mover } from './apoyo-cambios';
import {
  acortada,
  aFavor,
  CAMBIO,
  devolucion,
  devolver,
  devueltas,
  EN_USO,
  niega,
  sinFuga,
} from './apoyo-devolver';
import { desdeHoy, limpiarFolios, pagar, pago, saldoDe, turnos, ver } from './apoyo-folios';
import { estados, registroDesde } from './apoyo-habitaciones';
import { consumido, cuadra, pagarCuenta, repartida, repartir, saldos } from './apoyo-repartos';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Devolver a la vez que otro devuelve, cobra, anula, reparte, cancela o mueve (#236): ni un peso de más. */
const marca = registroDesde().length;
let personal: Empleado[];
let jefas: Empleado[];
let tipoId: string;
let ids: readonly string[];
const alguien = turnos(() => personal);
const jefa = turnos(() => jefas);
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Unas veces llega antes uno y otras el otro. */
const tras = <T>(ms: number, f: () => Promise<T>): Promise<T> => esperar(ms).then(f);

usarIpsDesde(25856);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId, ids } = await enVenta(dueno, 50));
  personal = await recepcionistas(18);
  jefas = await administradoras(12);
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

describe('contra otra devolución', () => {
  it('doce distintas por todo: entra una y los demás lo saben', async () => {
    for (let i = 0; i < 3; i += 1) {
      const { id } = await aFavor(alguien(), tipoId);
      const rs = await Promise.all(veces(12, () => devolver(jefa(), id)));
      expect(estados(rs)).toEqual({ 200: 1, 409: 11 });
      for (const r of rs.filter((x) => x.estado === 409)) niega(r, 409, CAMBIO);
      expect([await saldoDe(alguien(), id), await devueltas(id)]).toEqual(['0.00', [1, 0, 1, 0]]);
    }
  });

  it('doce veces la misma: todas 200, un renglón y un evento; el mismo id con otro monto, no', async () => {
    const { id } = await aFavor(alguien(), tipoId);
    const uno = devolucion({ monto: '92000.00' });
    const rs = await Promise.all(veces(12, () => devolver(jefa(), id, uno)));
    expect(estados(rs)).toEqual({ 200: 12 });
    expect(new Set(rs.map((r) => r.json?.saldo))).toEqual(new Set(['-100000.00']));
    expect(await devueltas(id)).toEqual([1, 0, 1, 0]);
    const { movimientoId } = devolucion();
    const otros = await Promise.all(
      veces(6, (i) =>
        devolver(
          jefa(),
          id,
          devolucion({ movimientoId, monto: `${i + 1}.00`, aFavorVisto: '100000.00' }),
        ),
      ),
    );
    expect(estados(otros)).toEqual({ 200: 1, 409: 5 });
    for (const r of otros.filter((x) => x.estado === 409)) niega(r, 409, EN_USO);
  });

  it('el mismo id a la vez en dos reservas: solo en una', async () => {
    for (let i = 0; i < 4; i += 1) {
      const [a, b] = [await aFavor(alguien(), tipoId), await aFavor(alguien(), tipoId)];
      const uno = devolucion();
      const rs = await Promise.all([a, b].map(({ id }) => devolver(jefa(), id, uno)));
      expect(estados(rs)).toEqual({ 200: 1, 409: 1 });
      niega(
        rs.find((r) => r.estado === 409)!,
        409,
        EN_USO,
      );
    }
  });
});

describe('contra el dinero', () => {
  it('anular el pago a la vez: o ya no hay a favor, o queda debiendo lo devuelto', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { id, abono } = await aFavor(alguien(), tipoId);
      const [d, a] = await Promise.all([
        tras((i % 3) * 3, () => devolver(jefa(), id)),
        tras(i % 2 ? 4 : 0, () => anular(jefa(), id, 'pagos', abono.movimientoId)),
      ]);
      sinFuga(a, 200, 'anular');
      if (d.estado !== 200) niega(d, 409, CAMBIO);
      expect(await saldoDe(alguien(), id)).toBe(d.estado === 200 ? '240000.00' : '48000.00');
    }
  });

  it('anular el consumo pagado a la vez: se devuelve solo si ya se anuló', async () => {
    for (let i = 0; i < 6; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      const agua = await consumido(alguien(), id);
      sinFuga(await pagarCuenta(alguien(), id, 1, '245000.00'), 200, 'pagar');
      const cinco = devolucion({ monto: '5000.00', aFavorVisto: '5000.00' });
      const [d, a] = await Promise.all([
        tras((i % 3) * 5, () => devolver(jefa(), id, cinco)),
        tras(i % 2 ? 8 : 0, () => anular(jefa(), id, 'consumos', agua)),
      ]);
      sinFuga(a, 200, 'anular');
      if (d.estado !== 200) niega(d, 409, CAMBIO);
      expect(await saldoDe(alguien(), id)).toBe(d.estado === 200 ? '0.00' : '-5000.00');
      // Con el consumo ya devuelto, recepción tampoco lo anula otra vez.
      niegaAnular(
        await anular(alguien(), id, 'consumos', agua, { motivo: 'otra-cuenta' }),
        ...([409, 'folio.ya_anulado'] as const),
      );
    }
  });

  it('repartir a la vez: no se devuelve lo que pasó a otra cuenta', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      await repartida(alguien(), id, 0, [null, 50, 50]);
      sinFuga(await pagarCuenta(alguien(), id, 2, '120000.00'), 200, 'paga la 2');
      sinFuga(await cancelar(alguien(), id, '48000.00'), 200, 'cancelar');
      const todo = devolucion({ cuenta: 2, monto: '96000.00', aFavorVisto: '96000.00' });
      const [d, r] = await Promise.all([
        tras(i % 2 ? 4 : 0, () => devolver(jefa(), id, todo)),
        tras(i % 4 > 1 ? 4 : 0, () => repartir(alguien(), id, 1, [null, 0, 100])),
      ]);
      sinFuga(r, 200, 'repartir');
      if (d.estado !== 200) niega(d, 409, CAMBIO);
      const f = await ver(alguien(), id);
      cuadra(f);
      expect(saldos(f)).toEqual(d.estado === 200 ? [0, 24_000] : [0, -72_000]);
    }
  });
});

describe('contra la reserva', () => {
  it('cancelar y pagar a la vez: el dinero que sale nunca pasa del que quedó a favor', async () => {
    for (let i = 0; i < 6; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      const casi = pago({ monto: '200000.00' });
      sinFuga(await pagar(alguien(), id, casi), 200, 'abono');
      const visto = { monto: '152000.00', aFavorVisto: '152000.00' };
      const resto = pago({ monto: '40000.00', saldoVisto: '40000.00' });
      const [k, p, d] = await Promise.all([
        tras((i % 3) * 3, () => cancelar(alguien(), id, '48000.00')),
        tras(i % 2 ? 3 : 0, () => pagar(alguien(), id, resto)),
        tras(5 + i, () => devolver(jefa(), id, devolucion(visto))),
      ]);
      sinFuga(k, 200, 'cancelar');
      if (p.estado !== 200) niega(p, 409, 'folio.saldo_cambio');
      if (d.estado !== 200) niega(d, 409, CAMBIO);
      expect([p.estado, d.estado]).not.toEqual([200, 200]);
      const pagado = p.estado === 200 ? 240_000 : 200_000;
      const saldo = 48_000 - pagado + (d.estado === 200 ? 152_000 : 0);
      expect(await saldoDe(alguien(), id)).toBe(`${saldo}.00`);
    }
  });

  it('volver a alargar la estadía a la vez: o no se devuelve, o queda debiendo la noche', async () => {
    for (let i = 0; i < 5; i += 1) {
      const desde = 20 + i * 5;
      const id = await acortada(alguien(), tipoId, ids[49]!, desde);
      const larga = cuerpo(ids[49]!, [desde, desde + 3], { totalVisto: '360000.00' });
      const noche = devolucion({ monto: '120000.00', aFavorVisto: '120000.00' });
      const [m, d] = await Promise.all([
        mover(alguien(), id, { ...larga, versionVista: 2 }),
        tras(i * 5, () => devolver(jefa(), id, noche)),
      ]);
      sinFuga(m, 200, 'alargar');
      if (d.estado !== 200) niega(d, 409, CAMBIO);
      expect(await saldoDe(alguien(), id)).toBe(d.estado === 200 ? '120000.00' : '0.00');
    }
  });
});

it('ninguna carrera dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|deadlock|40P01/));
