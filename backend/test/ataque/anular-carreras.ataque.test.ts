import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  administradoras,
  anulaciones,
  anular,
  conMovimientos,
  niega,
  quitarAdministradoras,
  sinFuga,
  type Tipo,
} from './apoyo-anular';
import { cancelar, condiciones } from './apoyo-cambios';
import {
  anotados,
  cargar,
  consumo,
  desdeHoy,
  limpiarFolios,
  pagar,
  pago,
  saldoDe,
  turnos,
} from './apoyo-folios';
import { estados, registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Anular a la vez que otro anula, cobra, carga o cancela (#87): una sola vez y ni un peso de diferencia. */
const marca = registroDesde().length;
let personal: Empleado[];
let jefas: Empleado[];
let tipoId: string;
const alguien = turnos(() => personal);
const jefa = turnos(() => jefas);
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

usarIpsDesde(5888);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 40));
  personal = await recepcionistas(10);
  jefas = await administradoras(6);
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

const cuenta = async () => {
  const id = await desdeHoy(alguien(), tipoId);
  return { id, ...(await conMovimientos(alguien(), id)) };
};
const malas = (rs: readonly Respuesta[], codigo: string, estado = 409) => {
  for (const r of rs.filter((x) => x.estado !== 200)) niega(r, estado, codigo);
};
const anulado: Readonly<Record<Tipo, string>> = { consumos: '140000.00', pagos: '245000.00' };

describe('anular contra anular', () => {
  it('doce veces lo mismo: todas 200, un renglón, un evento y el mismo saldo', async () => {
    for (const tipo of ['consumos', 'pagos'] as const) {
      const c = await cuenta();
      const rs = await Promise.all(veces(12, () => anular(jefa(), c.id, tipo, c[tipo])));
      expect(estados(rs)).toEqual({ 200: 12 });
      expect(new Set(rs.map((r) => r.json?.saldo))).toEqual(new Set([anulado[tipo]]));
      expect(await anulaciones(c.id)).toEqual([1, 1]);
    }
  });

  it('con motivos distintos: gana uno y a los demás les dice que ya estaba', async () => {
    const motivos = ['repetido', 'valor-equivocado', 'otra-cuenta', 'no-recibido'];
    for (let i = 0; i < 4; i += 1) {
      const tipo = i % 2 ? 'consumos' : 'pagos';
      const c = await cuenta();
      const rs = await Promise.all(
        motivos.map((motivo) => anular(jefa(), c.id, tipo, c[tipo], { motivo })),
      );
      expect(estados(rs)).toEqual({ 200: 1, 409: 3 });
      malas(rs, 'folio.ya_anulado');
      expect(await anulaciones(c.id)).toEqual([1, 1]);
      expect(await saldoDe(alguien(), c.id)).toBe(anulado[tipo]);
    }
  });
});

describe('anular contra anotar', () => {
  it('un pago con el saldo viejo: o entró antes, o no entra', async () => {
    for (let i = 0; i < 8; i += 1) {
      const c = await cuenta();
      const tipo = i % 2 ? 'consumos' : 'pagos';
      const todo = pago({ monto: '145000.00', saldoVisto: '145000.00' });
      const [a, p] = await Promise.all([
        esperar((i % 4) * 3).then(() => anular(jefa(), c.id, tipo, c[tipo])),
        esperar(i < 4 ? 0 : 5).then(() => pagar(alguien(), c.id, todo)),
      ]);
      sinFuga(a, 200, 'anular');
      malas([p], 'folio.saldo_cambio');
      const debe = Number.parseInt(anulado[tipo], 10) - (p.estado === 200 ? 145_000 : 0);
      expect(await saldoDe(alguien(), c.id)).toBe(`${debe}.00`);
      expect(await anotados(c.id)).toHaveLength(p.estado === 200 ? 4 : 3);
    }
  });

  it('el consumo que apenas se está cargando, y su reenvío: nunca queda una anulación suelta', async () => {
    for (let i = 0; i < 6; i += 1) {
      const id = await desdeHoy(alguien(), tipoId);
      const uno = consumo();
      const [c, a, d] = await Promise.all([
        cargar(alguien(), id, uno),
        esperar(i * 3).then(() => anular(alguien(), id, 'consumos', uno.movimientoId)),
        esperar(i * 2).then(() => cargar(alguien(), id, uno)),
      ]);
      expect(estados([c, d])).toEqual({ 200: 2 });
      malas([a], 'folio.movimiento_no_encontrado', 404);
      const fue = a.estado === 200;
      expect(await saldoDe(alguien(), id)).toBe(fue ? '240000.00' : '245000.00');
      expect(await anulaciones(id)).toEqual(fue ? [1, 1] : [0, 0]);
    }
  });
});

it('anular contra cancelar la reserva: las dos entran y se debe solo el cobro', async () => {
  for (let i = 0; i < 6; i += 1) {
    const c = await cuenta();
    const rs = await Promise.all([
      esperar((i % 3) * 4).then(() => cancelar(alguien(), c.id, '48000.00')),
      anular(jefa(), c.id, 'pagos', c.pagos),
      // En una cancelada solo ella puede.
      esperar(i).then(() => anular(jefa(), c.id, 'consumos', c.consumos)),
    ]);
    expect(estados(rs), rs.map((r) => r.texto).join()).toEqual({ 200: 3 });
    expect(await saldoDe(alguien(), c.id)).toBe('48000.00');
    expect(await anulaciones(c.id)).toEqual([2, 2]);
  }
});

it('una ráfaga mezclada en la misma sede no se interbloquea ni da un 500', async () => {
  const cuentas = [await cuenta(), await cuenta(), await cuenta()];
  const rs = await Promise.all(
    veces(30, (i) => {
      const c = cuentas[i % 3]!;
      if (i % 5 === 0) return cargar(alguien(), c.id);
      if (i % 5 === 1) return anular(jefa(), c.id, 'pagos', c.pagos);
      if (i % 5 === 2) return anular(jefa(), c.id, 'consumos', c.consumos);
      if (i % 5 === 3) return cancelar(alguien(), c.id, '48000.00');
      return pagar(alguien(), c.id, pago({ monto: '1.00', saldoVisto: '145000.00' }));
    }),
  );
  for (const r of rs) expect([200, 409, 503], r.texto).toContain(r.estado);
  for (const c of cuentas) {
    const [renglones, eventos] = await anulaciones(c.id);
    expect(eventos).toBe(renglones);
    expect(renglones).toBeLessThanOrEqual(2);
  }
});

it('ninguna carrera dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|deadlock|40P01/));
