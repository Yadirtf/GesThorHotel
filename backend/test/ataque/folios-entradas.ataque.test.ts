import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { correr } from './apoyo-cambios';
import {
  anotados,
  cargar,
  consumo,
  desdeHoy,
  folioDe,
  limpiarFolios,
  niega,
  pagar,
  pago,
  saldoDe,
  sinAnotar,
  sinFuga,
  turnos,
} from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Montos y cuerpos hostiles contra la cuenta (#86), y consumos fuera de fechas. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let tipoId: string;
let id: string;
const alguien = turnos(() => personal);
const letra = (...codigos: number[]) => String.fromCodePoint(...codigos);

usarIpsDesde(3328);
beforeAll(async () => {
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 20));
  personal = await recepcionistas(14);
  id = await desdeHoy(alguien(), tipoId);
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

const MONTOS = [
  ...[5000, 0, -1, 1.5, 1e21, true, null, [], ['5000.00'], {}, '', ' '],
  ...['0.00', '-5000.00', '+5000.00', '5000', '5000.0', '5000.000', '5000.01', '5000.50'],
  ...['05000.00', '5,000.00', '5.000,00', ' 5000.00', '5000.00 ', '5000.00\n', '$5000.00'],
  ...['5e3', '5.00e3', '0x10.00', 'NaN', 'Infinity', "5000.00'--", '10000000000000.00'],
  ...[`${letra(0x665)}000.00`, `${letra(0xff15)}000.00`, `5000${letra(0x66b)}00`, '9'.repeat(5e4)],
];

describe('montos', () => {
  it('número, negativo, con decimales, exponente, unicode o enorme: 400 en los tres campos', () =>
    sinAnotar(async () => {
      for (const monto of MONTOS) {
        const muestra = JSON.stringify(monto).slice(0, 40);
        sinFuga(await cargar(alguien(), id, consumo({ monto })), 400, `consumo ${muestra}`);
        sinFuga(await pagar(alguien(), id, pago({ monto })), 400, `pago ${muestra}`);
        const visto = pago({ monto: '1.00', saldoVisto: monto });
        sinFuga(await pagar(alguien(), id, visto), 400, `saldo ${muestra}`);
      }
    }));

  it('un consumo de más de cien millones, o un pago mayor que lo que falta: no entra', () =>
    sinAnotar(async () => {
      for (const monto of ['100000001.00', '9999999999999.00'])
        niega(await cargar(alguien(), id, consumo({ monto })), 400, 'folio.monto_invalido');
      for (const monto of ['240001.00', '9999999999999.00'])
        niega(await pagar(alguien(), id, pago({ monto })), 409, 'folio.pago_mayor_al_saldo');
      for (const saldoVisto of ['239999.00', '240001.00', '1.00', '9999999999999.00'])
        niega(
          await pagar(alguien(), id, pago({ monto: '1.00', saldoVisto })),
          409,
          'folio.saldo_cambio',
        );
    }));

  it('suma exacto con el máximo de consumo y no deja pagar cuando ya no falta nada', async () => {
    const otra = await desdeHoy(alguien(), tipoId);
    sinFuga(await cargar(alguien(), otra, consumo({ monto: '100000000.00' })), 200, 'máximo');
    const todo = { monto: '100240000.00', saldoVisto: '100240000.00' };
    const r = await pagar(alguien(), otra, pago(todo));
    sinFuga(r, 200, 'todo');
    expect(r.json?.saldo).toBe('0.00');
    niega(await pagar(alguien(), otra, pago(todo)), 409, 'folio.saldo_cambio');
    sinFuga(await pagar(alguien(), otra, pago({ monto: '1.00', saldoVisto: '0.00' })), 400, 'cero');
  });
});

describe('cuerpos', () => {
  it('campos de más: 400 y no se anota', () =>
    sinAnotar(async () => {
      for (const extra of [
        { empresaId: hotelA.empresaId },
        { sedeId: hotelA.sedeSinRol },
        { reservaId: id },
        { registradoEn: '2020-01-01T00:00:00Z' },
        ...[{ tipo: 'pago' }, { saldo: '0.00' }, { constructor: {} }],
      ]) {
        sinFuga(await cargar(alguien(), id, consumo(extra)), 400, JSON.stringify(extra));
        sinFuga(await pagar(alguien(), id, pago(extra)), 400, JSON.stringify(extra));
      }
      sinFuga(await cargar(alguien(), id, { ...pago() }), 400, 'pago como consumo');
      sinFuga(await pagar(alguien(), id, { ...consumo() }), 400, 'consumo como pago');
    }));

  it('ids raros, JSON roto, enorme, con __proto__ o de otro tipo: 4xx y nunca un 500', () =>
    sinAnotar(async () => {
      for (const movimientoId of ['x', '', null, 1, [], `${id}'`, `{${id}}`, `${id}\n`])
        for (const r of [
          await cargar(alguien(), id, consumo({ movimientoId })),
          await pagar(alguien(), id, pago({ movimientoId })),
        ])
          sinFuga(r, 400, `id ${JSON.stringify(movimientoId)}`);
      const bueno = JSON.stringify(consumo());
      for (const [crudo, estado] of [
        ['{', 400],
        ['[]', 400],
        ['null', 400],
        ['"x"', 400],
        ['', 400],
        [`{"__proto__":{"monto":"1.00"},${bueno.slice(1)}`, 400],
        [`${'['.repeat(20_000)}`, 400],
        [JSON.stringify(consumo({ concepto: 'a'.repeat(2_000_000) })), 413],
      ] as const) {
        const { token } = personal[0]!;
        const r = await pedir('POST', `${folioDe(id)}/consumos`, {
          crudo,
          cabeceras: { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId },
          desde: ipNueva(),
        });
        sinFuga(r, estado, crudo.slice(0, 40));
      }
    }));

  it('ids en mayúsculas son los mismos: el reintento no cobra otra vez', async () => {
    const otra = await desdeHoy(alguien(), tipoId);
    const uno = pago({ monto: '1000.00' });
    sinFuga(await pagar(alguien(), otra, uno), 200, 'minúsculas');
    const gritado = { ...uno, movimientoId: uno.movimientoId.toUpperCase() };
    sinFuga(await pagar(alguien(), otra.toUpperCase(), gritado), 200, 'mayúsculas');
    expect(await anotados(otra)).toHaveLength(1);
  });
});

it('consumos solo desde la entrada hasta el día siguiente a la salida; pagos siempre', async () => {
  const otra = await desdeHoy(alguien(), tipoId);
  for (const [desde, hasta, admite] of [
    ...([
      [1, 3, false],
      [0, 2, true],
      [-2, 0, true],
    ] as const),
    ...([
      [-3, -1, true],
      [-4, -2, false],
      [-400, -398, false],
    ] as const),
  ]) {
    await correr(otra, desde, hasta);
    const r = await cargar(alguien(), otra, consumo({ monto: '1.00' }));
    if (admite) sinFuga(r, 200, `${desde}`);
    else niega(r, 409, 'folio.no_admite_consumos', `${desde}`);
    const saldoVisto = await saldoDe(alguien(), otra);
    sinFuga(
      await pagar(alguien(), otra, pago({ monto: '1.00', saldoVisto })),
      200,
      `pago ${desde}`,
    );
  }
});

it('nada de esto dejó errores del servidor ni datos en el registro', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|movimientos_folio/));
