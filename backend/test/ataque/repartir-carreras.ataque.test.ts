import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  administradoras,
  anulaciones,
  anular,
  niega as niegaAnular,
  quitarAdministradoras,
} from './apoyo-anular';
import { cancelar, condiciones, cuerpo, mover } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { desdeHoy, limpiarFolios, niega, sinFuga, turnos, ver } from './apoyo-folios';
import { estados, registroDesde } from './apoyo-habitaciones';
import {
  consumido,
  cuadra,
  guardados,
  pagarCuenta,
  repartida,
  repartir,
  saldos,
} from './apoyo-repartos';
import { despedir, type Empleado, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Dividir a la vez que otro divide, cobra, anula, cancela o mueve (#96): ni un peso creado, perdido o a favor. */
const marca = registroDesde().length;
const CAMBIO = 'folio.reparto_cambio';
const A_FAVOR = 'folio.reparto_deja_a_favor';
let personal: Empleado[];
let jefas: Empleado[];
let tipoId: string;
let ids: readonly string[];
const alguien = turnos(() => personal);
const jefa = turnos(() => jefas);
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

usarIpsDesde(24320);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId, ids } = await enVenta(dueno, 45));
  personal = await recepcionistas(16);
  jefas = await administradoras(2);
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

describe('repartir contra repartir', () => {
  it('doce veces lo mismo: todas 200, una versión y un evento', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const rs = await Promise.all(veces(12, () => repartir(alguien(), id, 0, [null, 0, 100])));
    expect(estados(rs)).toEqual({ 200: 12 });
    for (const r of rs) expect(r.json?.versionReparto).toBe(1);
    expect(await guardados(id)).toEqual([1, 1, 1]);
  });

  it('distintos sobre la misma pantalla: gana uno y los demás lo saben', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const agua = await consumido(alguien(), id);
    const rs = await Promise.all(
      veces(10, (i) =>
        // Unos el hospedaje y otros el consumo: sin tocar lo mismo, también se avisa.
        repartir(alguien(), id, 0, [i % 2 ? agua : null, i, 100 - i]),
      ),
    );
    expect(estados(rs)).toEqual({ 200: 1, 409: 9 });
    for (const r of rs.filter((x) => x.estado === 409)) niega(r, 409, CAMBIO);
    expect(await guardados(id)).toEqual([1, 1, 1]);
    cuadra(await ver(alguien(), id));
  });
});

describe('repartir contra el dinero', () => {
  it('pagar la 2 mientras se junta todo en la 1: entra uno de los dos', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      await repartida(alguien(), id, 0, [null, 0, 100]);
      const [r, p] = await Promise.all([
        esperar(i % 2 ? 4 : 0).then(() => repartir(alguien(), id, 1, [null, 100])),
        esperar(i % 4 > 1 ? 4 : 0).then(() => pagarCuenta(alguien(), id, 2, '240000.00')),
      ]);
      expect([r.estado, p.estado].sort()).toEqual([200, 409]);
      if (r.estado === 409) niega(r, 409, A_FAVOR);
      else niega(p, 409, 'folio.saldo_cambio');
      const f = await ver(alguien(), id);
      cuadra(f);
      expect(saldos(f)).toEqual(r.estado === 200 ? [240_000] : [0, 0]);
    }
  });

  it('dos cuentas pagadas a la vez: cada una entra una vez', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    await repartida(alguien(), id, 0, [null, 50, 50]);
    const rs = await Promise.all(
      veces(12, (i) => pagarCuenta(alguien(), id, 1 + (i % 2), '120000.00')),
    );
    expect(estados(rs)).toEqual({ 200: 2, 409: 10 });
    expect(saldos(await ver(alguien(), id))).toEqual([0, 0]);
  });

  it('anular el consumo mientras se mueve: se anula una vez y ninguna queda a favor', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      const agua = await consumido(alguien(), id);
      await repartida(alguien(), id, 0, [null, 0, 100]);
      sinFuga(await pagarCuenta(alguien(), id, 1, '5000.00'), 200, 'paga el agua');
      // Pagado en la 1: solo se anula si primero entra el cambio, y ese cambio no cabe si ya se anuló.
      const [r, a] = await Promise.all([
        esperar(i % 2 ? 4 : 0).then(() =>
          repartir(alguien(), id, 1, [agua, 0, 100], [null, 3, 97]),
        ),
        esperar(i % 4 > 1 ? 4 : 0).then(() => anular(alguien(), id, 'consumos', agua)),
      ]);
      sinFuga(r, 200, 'repartir');
      if (a.estado !== 200) niegaAnular(a, 403, 'folio.anular_pide_autorizacion');
      const f = await ver(alguien(), id);
      cuadra(f);
      expect(saldos(f)).toEqual([2_200, a.estado === 200 ? 232_800 : 237_800]);
      expect(await anulaciones(id)).toEqual(a.estado === 200 ? [1, 1] : [0, 0]);
    }
  });
});

describe('repartir contra la reserva', () => {
  it('cancelar a la vez, con una cuenta pagada: cuadra y repartir no agranda lo que tiene a favor', async () => {
    for (let i = 0; i < 6; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      await repartida(alguien(), id, 0, [null, 50, 50]);
      sinFuga(await pagarCuenta(alguien(), id, 2, '120000.00', '60000.00'), 200, 'abona la 2');
      const [c, r] = await Promise.all([
        esperar(i % 2 ? 5 : 0).then(() => cancelar(jefa(), id, '48000.00')),
        esperar(i % 3 ? 3 : 0).then(() => repartir(alguien(), id, 1, [null, 75, 25])),
      ]);
      sinFuga(c, 200, 'cancelar');
      // Antes de cancelar cabe (la 2 debe 60.000 y paga 60.000); después dejaría más a favor.
      if (r.estado !== 200) niega(r, 409, A_FAVOR);
      const f = await ver(alguien(), id);
      cuadra(f);
      expect(saldos(f)).toEqual(r.estado === 200 ? [36_000, -48_000] : [24_000, -36_000]);
    }
  });

  it('alargar la estadía a la vez: se reparten las noches que quedaron', async () => {
    for (let i = 0; i < 5; i += 1) {
      const fechas = { habitacionId: ids[44], entrada: dia(20 + i * 5), salida: dia(22 + i * 5) };
      const id = (await vendida(alguien(), tipoId, fechas)).p.reservaId;
      const larga = cuerpo(ids[44]!, [20 + i * 5, 23 + i * 5], { totalVisto: '360000.00' });
      const [m, r] = await Promise.all([
        mover(alguien(), id, larga),
        esperar(i * 4).then(() => repartir(alguien(), id, 0, [null, 33, 67])),
      ]);
      sinFuga(m, 200, 'mover');
      sinFuga(r, 200, 'repartir');
      const f = await ver(alguien(), id);
      cuadra(f);
      expect(saldos(f)).toEqual([118_800, 241_200]);
    }
  });
});

it('ninguna carrera dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|deadlock|40P01/));
