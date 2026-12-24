import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  administradoras,
  anulaciones,
  anular,
  niega as niegaAnular,
  quitarAdministradoras,
} from './apoyo-anular';
import { cancelar, condiciones, correr } from './apoyo-cambios';
import {
  desdeHoy,
  limpiarFolios,
  niega,
  pagar,
  pago,
  sinAnotar,
  sinFuga,
  turnos,
  ver,
} from './apoyo-folios';
import {
  type Cargo,
  consumido,
  cuadra,
  guardados,
  pagarCuenta,
  repartida,
  repartir,
  saldos,
} from './apoyo-repartos';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Dividir para sacar dinero (#96): juntar cuentas pagadas, esquivar la autorización de anular o ganar un redondeo. */
const A_FAVOR = 'folio.reparto_deja_a_favor';
let personal: Empleado[];
let jefa: Empleado;
let tipoId: string;
const alguien = turnos(() => personal);

usarIpsDesde(24064);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 14));
  personal = await recepcionistas(12);
  jefa = (await administradoras(1))[0]!;
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

it('cien repartos al azar con montos impares: siempre suma exacto y en pesos enteros', async () => {
  const id = await desdeHoy(alguien(), tipoId);
  const cargos: (string | null)[] = [null];
  for (const monto of ['1.00', '3.00', '99999999.00', '33333.00'])
    cargos.push(await consumido(alguien(), id, monto));
  let semilla = 96;
  const azar = (n: number) => (semilla = (semilla * 48_271) % 2_147_483_647) % n;
  let version = 0;
  for (let i = 0; i < 100; i += 1) {
    const cortes = [0, 100, azar(101), azar(101), azar(101), azar(101)].sort((a, b) => a - b);
    const partes = cortes.slice(1).map((corte, j) => corte - cortes[j]!);
    const r = await repartir(alguien(), id, version, [cargos[azar(5)]!, ...partes]);
    sinFuga(r, 200, partes.join('-'));
    cuadra(r);
    expect(r.json?.saldo).toBe('100273336.00');
    expect(saldos(r).every((s) => s >= 0)).toBe(true);
    version = r.json!.versionReparto as number;
  }
  expect(await guardados(id)).toEqual([version, version, version]);
});

describe('con dinero adentro', () => {
  it('juntar, vaciar o rebajar una cuenta pagada: 409, sola o entre otros cargos', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const agua = await consumido(alguien(), id);
    await repartida(alguien(), id, 0, [null, 0, 100]);
    sinFuga(await pagarCuenta(alguien(), id, 2, '240000.00'), 200, 'paga la 2');
    await sinAnotar(async () => {
      for (const cargos of [
        [[null, 100]],
        [[null, 1, 99]],
        [[null, 0, 0, 0, 0, 100]],
        [
          [null, 100],
          [agua, 0, 100],
        ],
        [
          [null, 2, 98],
          [agua, 5, 95],
        ],
      ] as Cargo[][])
        niega(await repartir(alguien(), id, 1, ...cargos), 409, A_FAVOR, JSON.stringify(cargos));
      // Con ella en cero, tampoco recibe más: ni con lo que ve la pantalla vieja, que no manda la cuenta.
      const deMas = pago({ cuenta: 2, monto: '1.00', saldoVisto: '5000.00' });
      niega(await pagar(alguien(), id, deMas), 409, 'folio.saldo_cambio');
    });
  });

  it('la versión anterior de la app paga la 1 y solo si ve lo de la 1', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    await repartida(alguien(), id, 0, [null, 30, 70]);
    niega(await pagar(alguien(), id, pago()), 409, 'folio.saldo_cambio');
    const r = await pagar(alguien(), id, pago({ monto: '72000.00', saldoVisto: '72000.00' }));
    sinFuga(r, 200, 'sin cuenta');
    expect(saldos(r)).toEqual([0, 168_000]);
  });

  it('el mismo pago reenviado a otra cuenta no se anota dos veces ni se mueve', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    await repartida(alguien(), id, 0, [null, 50, 50]);
    const uno = pago({ cuenta: 5, monto: '1.00', saldoVisto: '120000.00' });
    niega(await pagar(alguien(), id, uno), 409, 'folio.saldo_cambio');
    sinFuga(await pagar(alguien(), id, { ...uno, cuenta: 2 }), 200, 'a la 2');
    await sinAnotar(async () => {
      sinFuga(await pagar(alguien(), id, { ...uno, cuenta: 2 }), 200, 'reintento');
      niega(await pagar(alguien(), id, { ...uno, cuenta: 1 }), 409, 'folio.id_en_uso');
    });
  });

  it('cancelada o terminada: se reparte la penalidad, pero el saldo a favor no crece', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    await repartida(alguien(), id, 0, [null, 50, 50]);
    sinFuga(await pagarCuenta(alguien(), id, 2, '120000.00'), 200, 'paga la 2');
    sinFuga(await cancelar(jefa.llamar, id, '48000.00'), 200, 'cancelar');
    const r = await ver(alguien(), id);
    cuadra(r);
    expect(saldos(r)).toEqual([24_000, -96_000]);
    await sinAnotar(async () => {
      for (const partes of [[100], [51, 49], [0, 0, 100]])
        niega(await repartir(alguien(), id, 1, [null, ...partes]), 409, A_FAVOR);
    });
    expect(saldos(await repartida(alguien(), id, 1, [null, 0, 100]))).toEqual([0, -72_000]);
  });
});

describe('esquivar la autorización de anular un consumo pagado', () => {
  const pide = 'folio.anular_pide_autorizacion';

  it('todo pagado: ningún reparto lo destraba, y que otra cuenta deba tampoco', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const agua = await consumido(alguien(), id);
    await repartida(alguien(), id, 0, [null, 0, 100]);
    sinFuga(await pagarCuenta(alguien(), id, 1, '5000.00'), 200, 'paga el agua');
    niegaAnular(await anular(alguien(), id, 'consumos', agua), 403, pide);
    niega(await repartir(alguien(), id, 1, [agua, 0, 100]), 409, A_FAVOR);
    sinFuga(await pagarCuenta(alguien(), id, 2, '240000.00'), 200, 'paga el resto');
    for (const cargos of [
      [[agua, 0, 100]],
      [
        [agua, 0, 100],
        [null, 3, 97],
      ],
    ] as Cargo[][])
      niega(await repartir(alguien(), id, 1, ...cargos), 409, A_FAVOR);
    niegaAnular(await anular(alguien(), id, 'consumos', agua), 403, pide);
    expect(await anulaciones(id)).toEqual([0, 0]);
  });

  it('cambiándolo por hospedaje que otra debe: no deja a nadie a favor y queda en la actividad', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const agua = await consumido(alguien(), id);
    await repartida(alguien(), id, 0, [null, 0, 100]);
    sinFuga(await pagarCuenta(alguien(), id, 1, '5000.00'), 200, 'paga el agua');
    niegaAnular(await anular(alguien(), id, 'consumos', agua), 403, pide);
    // Lo mismo que puede hacer si nunca se dividió: mientras se deba más que el consumo, no hay qué devolver.
    await repartida(alguien(), id, 1, [agua, 0, 100], [null, 3, 97]);
    const r = await anular(alguien(), id, 'consumos', agua);
    sinFuga(r, 200, 'sin autorización');
    cuadra(r);
    expect(saldos(r)).toEqual([2_200, 232_800]);
    expect([await guardados(id), await anulaciones(id)]).toEqual([
      [2, 3, 2],
      [1, 1],
    ]);
  });

  it('un consumo dividido y anulado: se borra peso a peso y ya no se reparte', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const agua = await consumido(alguien(), id, '10001.00');
    await repartida(alguien(), id, 0, [agua, 33, 33, 34]);
    const r = await anular(alguien(), id, 'consumos', agua);
    sinFuga(r, 200, 'anular');
    cuadra(r);
    expect(saldos(r)).toEqual([240_000]);
    await sinAnotar(async () =>
      niega(await repartir(alguien(), id, 1, [agua, 100]), 409, 'folio.ya_anulado'),
    );
    await correr(id, -90, -88);
    cuadra(await repartida(alguien(), id, 1, [null, 1, 99]));
  });
});
