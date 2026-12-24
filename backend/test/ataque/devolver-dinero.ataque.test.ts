import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { administradoras, anular, quitarAdministradoras } from './apoyo-anular';
import { cancelar, condiciones, correr } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import {
  acortada,
  aFavor,
  CAMBIO,
  DE_MAS,
  devolucion,
  devolver,
  devueltas,
  niega,
  PIDE,
  sinFuga,
} from './apoyo-devolver';
import {
  cargar,
  consumo,
  desdeHoy,
  limpiarFolios,
  pagar,
  pago,
  sinAnotar,
  turnos,
  ver,
} from './apoyo-folios';
import { consumido, cuadra, pagarCuenta, repartida, repartir, saldos } from './apoyo-repartos';
import { despedir, type Empleado, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Sacar de la caja más de lo que hay a favor (#236): de una vez, por partes, por cuentas o creando el saldo a favor. */
const A_FAVOR = 'folio.reparto_deja_a_favor';
const PIDE_ANULAR = 'folio.anular_pide_autorizacion';
let personal: Empleado[];
let jefas: Empleado[];
let jefa: Empleado;
let tipoId: string;
let ids: readonly string[];
const alguien = turnos(() => personal);
const autorizado = turnos(() => jefas);

usarIpsDesde(25344);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId, ids } = await enVenta(dueno, 16));
  personal = await recepcionistas(12);
  jefas = await administradoras(8);
  jefa = jefas[0]!;
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

/** La 1 debe $ 24.000 y la 2 tiene $ 96.000 a favor. */
async function dividida() {
  const id = await desdeHoy(alguien(), tipoId);
  await repartida(alguien(), id, 0, [null, 50, 50]);
  sinFuga(await pagarCuenta(alguien(), id, 2, '120000.00'), 200, 'paga la 2');
  sinFuga(await cancelar(alguien(), id, '48000.00'), 200, 'cancelar');
  return id;
}
const parte = (cuenta: number, aFavorVisto: string, monto = aFavorVisto) =>
  devolucion({ cuenta, aFavorVisto, monto });

describe('lo que hay a favor es el tope', () => {
  it('un peso de más, el máximo o mintiendo en lo visto: 409; por partes, hasta cero y ni uno más', async () => {
    const { id } = await aFavor(alguien(), tipoId);
    await sinAnotar(async () => {
      for (const monto of ['192001.00', '240000.00', '9999999999999.00'])
        niega(await devolver(autorizado(), id, devolucion({ monto })), 409, DE_MAS, monto);
      for (const aFavorVisto of ['191999.00', '192001.00', '9999999999999.00', '1.00'])
        for (const monto of ['1.00', aFavorVisto])
          niega(await devolver(autorizado(), id, devolucion({ monto, aFavorVisto })), 409, CAMBIO);
    });
    for (const [visto, monto] of [
      ['192000.00', '1.00'],
      ['191999.00', '191998.00'],
      ['1.00', '1.00'],
    ] as const) {
      const r = await devolver(autorizado(), id, parte(1, visto, monto));
      sinFuga(r, 200, visto);
      cuadra(r);
    }
    expect((await ver(alguien(), id)).json).toMatchObject({
      ...{ saldo: '0.00', totales: { pagos: '48000.00' } },
    });
    await sinAnotar(async () =>
      niega(await devolver(autorizado(), id, parte(1, '1.00')), 409, CAMBIO),
    );
  });

  it('una cuenta que debe, está en cero o ya terminó sin saldo a favor: nunca', async () => {
    const debe = await desdeHoy(alguien(), tipoId);
    const pagada = await desdeHoy(alguien(), tipoId);
    sinFuga(await pagarCuenta(alguien(), pagada, 1, '240000.00'), 200, 'pagar');
    const pasada = await desdeHoy(alguien(), tipoId);
    sinFuga(await pagarCuenta(alguien(), pasada, 1, '240000.00'), 200, 'pagar');
    await correr(pasada, -60, -58);
    await sinAnotar(async () => {
      for (const id of [debe, pagada, pasada])
        for (const cuenta of [1, 2, 5])
          for (const visto of ['240000.00', '1.00'])
            niega(await devolver(autorizado(), id, parte(cuenta, visto)), 409, CAMBIO);
    });
  });

  it('cada cuenta devuelve solo lo suyo: ni lo de otra, ni la suma, ni la que debe', async () => {
    const id = await dividida();
    expect(saldos(await ver(alguien(), id))).toEqual([24_000, -96_000]);
    await sinAnotar(async () => {
      for (const [cuenta, visto] of [
        [1, '96000.00'],
        [1, '24000.00'],
        [1, '72000.00'],
        [2, '72000.00'],
        [3, '96000.00'],
      ] as const)
        niega(await devolver(autorizado(), id, parte(cuenta, visto)), 409, CAMBIO);
      niega(await devolver(autorizado(), id, parte(2, '96000.00', '96001.00')), 409, DE_MAS);
    });
    // ADR-0029, punto 2: lo que debe la 1 no le quita a la 2 (lo que eso permite va en la última prueba).
    const r = await devolver(autorizado(), id, parte(2, '96000.00'));
    sinFuga(r, 200, 'la 2');
    cuadra(r);
    expect(saldos(r)).toEqual([24_000, 0]);
    // Y ya devuelta, repartir no le vuelve a dar saldo a favor.
    await sinAnotar(async () =>
      niega(await repartir(alguien(), id, 1, [null, 51, 49]), 409, A_FAVOR),
    );
  });
});

describe('crear el saldo a favor sin autorización', () => {
  it('recepción no lo crea anulando el pago, la devolución o lo consumido, ni repartiendo', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const agua = await consumido(alguien(), id, '100000.00');
    sinFuga(await pagarCuenta(alguien(), id, 1, '340000.00'), 200, 'pagar');
    await sinAnotar(async () => {
      niega(await anular(alguien(), id, 'consumos', agua), 403, PIDE_ANULAR);
      niega(await repartir(alguien(), id, 0, [agua, 0, 100]), 409, A_FAVOR);
      niega(await devolver(autorizado(), id, parte(1, '100000.00')), 409, CAMBIO);
    });
    sinFuga(await anular(jefa.llamar, id, 'consumos', agua), 200, 'autorizada');
    const uno = parte(1, '100000.00');
    sinFuga(await devolver(autorizado(), id, uno), 200, 'devolver');
    await sinAnotar(async () => {
      sinFuga(await anular(alguien(), id, 'pagos', uno.movimientoId), 403, 'anular la devolución');
      const falso = consumo({ monto: '-100000.00' });
      sinFuga(await cargar(alguien(), id, falso), 400, 'consumo en contra');
      niega(await devolver(autorizado(), id, parte(1, '100000.00')), 409, CAMBIO);
    });
  });

  it('en una reserva en pie: solo lo de la noche que quitó, y no baja de lo que cuesta', async () => {
    const id = await acortada(alguien(), tipoId, ids[15]!, 20);
    niega(await devolver(autorizado(), id, parte(1, '120000.00', '360000.00')), 409, DE_MAS);
    const r = await devolver(autorizado(), id, parte(1, '120000.00'));
    sinFuga(r, 200, 'la noche');
    expect(r.json).toMatchObject({ saldo: '0.00', totales: { pagos: '240000.00' } });
    niega(await devolver(autorizado(), id, parte(1, '120000.00')), 409, CAMBIO);
  });

  it('dividir antes de cancelar no deja devolver más que lo que la reserva tiene a favor', async () => {
    const [entrada, salida] = [dia(30), dia(32)];
    const { p } = await vendida(alguien(), tipoId, { entrada, salida });
    const id = p.reservaId;
    await repartida(alguien(), id, 0, [null, 50, 50]);
    const abono = { cuenta: 1, monto: '120000.00', saldoVisto: '120000.00' };
    sinFuga(await pagar(alguien(), id, pago(abono)), 200, 'la 1 paga lo suyo');
    sinFuga(await cancelar(alguien(), id, '0.00'), 200, 'cancelar sin cobro');
    // Como superusuario: con cobro, la 1 queda a favor y la 2 debe.
    await consultar('UPDATE cancelaciones SET penalidad = 48000 WHERE reserva_id = $1', [id]);
    expect(saldos(await ver(alguien(), id))).toEqual([-96_000, 24_000]);
    const suyo = parte(1, '96000.00');
    await sinAnotar(async () => niega(await devolver(alguien(), id, suyo), 403, PIDE));
    sinFuga(await devolver(autorizado(), id, suyo), 200, 'autorizada');
  });

  it('recepción no cancela a quien ya entró y se queda con lo que pagó', async () => {
    const { id } = await aFavor(alguien(), tipoId);
    const uno = devolucion();
    await sinAnotar(async () => {
      niega(await devolver(alguien(), id, uno), 403, PIDE);
      // Ni aprende cuánto hay a favor probando.
      niega(await devolver(alguien(), id, devolucion({ aFavorVisto: '1.00' })), 403, PIDE);
    });
    sinFuga(await devolver(autorizado(), id, uno), 200, 'autorizada');
    sinFuga(await devolver(alguien(), id, uno), 200, 'el mismo pedido ya hecho responde igual');
    expect(await devueltas(id)).toEqual([1, 0, 1, 0]);
  });

  it('antes de la entrada, recepción devuelve sola lo que quedó a favor', async () => {
    const id = await acortada(alguien(), tipoId, ids[14]!, 40);
    sinFuga(await devolver(alguien(), id, parte(1, '120000.00')), 200, 'la noche');
  });
});
