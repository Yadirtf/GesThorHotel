import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar, condiciones, cuerpo, descuadradas, mover } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import {
  anotados,
  cargar,
  consumo,
  desdeHoy,
  limpiarFolios,
  niega,
  pagar,
  pago,
  saldoDe,
  sinFuga,
  turnos,
} from './apoyo-folios';
import { estados, registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cobrar a la vez que otro cobra, consume, mueve o cancela (#86): ni un peso doble ni un saldo que no se vio. */
const playa = inject('entorno').hotelA.sedeSinRol;
const marca = registroDesde().length;
let personal: Empleado[];
let enPlaya: Empleado[];
let tipoId: string;
let ids: readonly string[];
const alguien = turnos(() => personal);
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

usarIpsDesde(3584);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId, ids } = await enVenta(dueno, 40));
  personal = await recepcionistas(14);
  enPlaya = await recepcionistas(2, 'hotelA', playa);
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

const buenas = (rs: readonly Respuesta[]) => rs.filter((r) => r.estado === 200);
const malas = (rs: readonly Respuesta[], codigo: string) => {
  for (const r of rs.filter((x) => x.estado !== 200)) niega(r, 409, codigo);
};

describe('doble envío', () => {
  it('doce veces el mismo pago o consumo: todas 200, un renglón y un evento', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const [c, p] = [consumo(), pago({ saldoVisto: '245000.00', monto: '245000.00' })];
    const consumos = await Promise.all(veces(12, () => cargar(alguien(), id, c)));
    const pagos = await Promise.all(veces(12, () => pagar(alguien(), id, p)));
    expect([estados(consumos), estados(pagos)]).toEqual([{ 200: 12 }, { 200: 12 }]);
    expect(new Set(pagos.map((r) => r.json?.saldo))).toEqual(new Set(['0.00']));
    expect((await anotados(id)).map((m) => [m.tipo, m.eventos])).toEqual([
      ['consumo', 1],
      ['pago', 1],
    ]);
  });

  it('el mismo id con montos o medios distintos: queda uno solo', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const { movimientoId } = pago();
    const rs = await Promise.all(
      veces(6, (i) => pagar(alguien(), id, pago({ movimientoId, monto: `${i + 1}000.00` }))),
    );
    expect(estados(rs)).toEqual({ 200: 1, 409: 5 });
    malas(rs, 'folio.id_en_uso');
    expect(await anotados(id)).toHaveLength(1);
  });

  it('el mismo id a la vez en dos sedes: solo entra en una y nunca un 500', async () => {
    const otro = await enVenta(await como('dueno', 'hotelA', playa), 5);
    for (let i = 0; i < 5; i += 1) {
      const aqui = await desdeHoy(alguien(), tipoId);
      const alla = await desdeHoy(enPlaya[i % 2]!.llamar, otro.tipoId);
      const uno = pago();
      const rs = await Promise.all([
        pagar(alguien(), aqui, uno),
        pagar(enPlaya[i % 2]!.llamar, alla, uno),
      ]);
      expect(estados(rs)).toEqual({ 200: 1, 409: 1 });
      malas(rs, 'folio.id_en_uso');
      expect([...(await anotados(aqui)), ...(await anotados(alla))]).toHaveLength(1);
    }
  });
});

describe('sobre el mismo saldo', () => {
  it('doce pagos distintos por todo: entra uno', async () => {
    for (let i = 0; i < 3; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      const rs = await Promise.all(veces(12, () => pagar(alguien(), id)));
      expect(estados(rs)).toEqual({ 200: 1, 409: 11 });
      malas(rs, 'folio.saldo_cambio');
      expect(await saldoDe(alguien(), id)).toBe('0.00');
    }
  });

  it('pago y consumos cruzados: el pago solo entra sobre el saldo que se vio', async () => {
    for (let i = 0; i < 6; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      const [p, ...cs] = await Promise.all([
        esperar(i % 2 ? 6 : 0).then(() => pagar(alguien(), id)),
        ...veces(4, () => esperar(i % 2 ? 0 : 6).then(() => cargar(alguien(), id))),
      ]);
      expect(estados(cs)).toEqual({ 200: 4 });
      malas([p], 'folio.saldo_cambio');
      expect(await saldoDe(alguien(), id)).toBe(p.estado === 200 ? '20000.00' : '260000.00');
    }
  });
});

describe('cruzado con la reserva', () => {
  it('pago, consumo y cancelación: se ordenan y la cuenta cuadra con lo respondido', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      const [k, p, c] = await Promise.all([
        esperar((i % 4) * 4).then(() => cancelar(alguien(), id, '48000.00')),
        pagar(alguien(), id),
        cargar(alguien(), id),
      ]);
      sinFuga(k, 200, 'cancelar');
      malas([p], 'folio.saldo_cambio');
      malas([c], 'folio.no_admite_consumos');
      const debe = 48_000 + (c.estado === 200 ? 5_000 : 0) - (p.estado === 200 ? 240_000 : 0);
      expect(await saldoDe(alguien(), id)).toBe(`${debe}.00`);
      expect(await anotados(id)).toHaveLength(buenas([p, c]).length);
      niega(await cargar(alguien(), id), 409, 'folio.no_admite_consumos');
    }
  });

  it('pago y alargar la estadía: nunca queda pagado un total que ya no era', async () => {
    for (let i = 0; i < 6; i += 1) {
      const fechas = { habitacionId: ids[39], entrada: dia(20 + i * 5), salida: dia(22 + i * 5) };
      const id = (await vendida(alguien(), tipoId, fechas)).p.reservaId;
      const larga = cuerpo(ids[39]!, [20 + i * 5, 23 + i * 5], { totalVisto: '360000.00' });
      const [m, p] = await Promise.all([
        mover(alguien(), id, larga),
        // Unas veces llega antes el pago y otras el cambio.
        esperar(i * 6).then(() => pagar(alguien(), id)),
      ]);
      sinFuga(m, 200, 'mover');
      malas([p], 'folio.saldo_cambio');
      expect(await saldoDe(alguien(), id)).toBe(p.estado === 200 ? '120000.00' : '360000.00');
    }
    expect(await descuadradas()).toBe(0);
  });

  it('una ráfaga mezclada no se interbloquea ni da un 500', async () => {
    const reservas: string[] = [];
    for (let i = 0; i < 4; i += 1) reservas.push(await desdeHoy(alguien(), tipoId));
    const rs = await Promise.all(
      veces(28, (i) => {
        const id = reservas[i % 4]!;
        if (i % 7 === 6) return cancelar(alguien(), id, '48000.00');
        return i % 2 ? pagar(alguien(), id, pago({ monto: '1.00' })) : cargar(alguien(), id);
      }),
    );
    for (const r of rs) expect([200, 409, 503], r.texto).toContain(r.estado);
    expect(buenas(rs).length).toBeGreaterThan(0);
  });
});

it('ninguna carrera dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|deadlock|40P01/));
