import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { administradoras, anular } from './apoyo-anular';
import { cancelar, cuerpo, mover } from './apoyo-cambios';
import { devolucion, devolver } from './apoyo-devolver';
import { cajasAbiertas, cargar, consumo, pagar, pago, turnos, ver } from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import { deshacer } from './apoyo-llegadas';
import { consumido, pagarCuenta, repartida, repartir, saldos } from './apoyo-repartos';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import {
  anotado,
  niega,
  quienesSalen,
  type QuienesSalen,
  salio,
  salir,
  sinFuga,
  volver,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { deshacerPase, fiada, limpiarTraslados, pasada, pasar, traslado } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** El check-out y el dinero (#102): nadie se va debiendo ni con saldo a favor, y después los cargos no cambian. */
const marca = registroDesde().length;
const CERRADA = 'folio.estadia_cerrada';
let personal: Empleado[];
let jefas: Empleado[];
let h: QuienesSalen;
let empresa: string;
const alguien = turnos(() => personal);
const jefa = turnos(() => jefas);

usarIpsDesde(43520);
beforeAll(async () => {
  await limpiarTraslados();
  h = await quienesSalen(await como('dueno'), 50);
  personal = await recepcionistas(12);
  jefas = await administradoras(4);
  empresa = await fiada();
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});
const DE_120 = { saldoVisto: '120000.00' };
/** El check-out y lo otro a la vez; devuelve si salió y cómo quedó cada uno. */
async function cruce(i: number, id: string, otro: () => Promise<Respuesta>) {
  await cajasAbiertas(id);
  const [sale, r] = await Promise.all([
    esperar(i % 3).then(() => salir(alguien(), id)),
    esperar(i % 4).then(otro),
  ]);
  for (const x of [sale, r]) {
    expect([200, 409], x.texto).toContain(x.estado);
    sinFuga(x, x.estado, 'cruce');
  }
  const cuentas = saldos(await ver(alguien(), id));
  const vigente = (await anotado(id)).vigente;
  expect(vigente !== null).toBe(sale.estado === 200);
  return { sale, r, cuentas };
}

describe('a la vez que el dinero', () => {
  it('un consumo o repartir: sale en cero o no sale, y el otro lo respeta', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { id } = await h.pagada(alguien());
      const { sale, r, cuentas } = await cruce(i, id, () =>
        i % 2 ? cargar(alguien(), id) : repartir(alguien(), id, 0, [null, 50, 50]),
      );
      expect([sale.estado, r.estado].sort()).toEqual([200, 409]);
      if (sale.estado === 200) {
        // Repartir lo ya pagado dejaría a una con saldo a favor: tampoco se puede si llega primero.
        expect([CERRADA, 'folio.reparto_deja_a_favor']).toContain(r.json?.codigo);
        expect(cuentas).toEqual([0]);
      } else niega(sale, 409, 'salida.saldo_pendiente');
    }
  });

  it('pagar, pasar a la empresa o deshacer el pase: solo sale lo que quedó en cero', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { id } = await h.debiendo(alguien(), { companiaId: empresa });
      const pase = i % 3 === 2 ? await pasada(alguien(), id, empresa, DE_120) : null;
      const { sale, r, cuentas } = await cruce(i, id, () => {
        if (pase) return deshacerPase(jefa(), id, pase.trasladoId);
        return i % 3
          ? pasar(alguien(), id, traslado(empresa, DE_120))
          : pagar(alguien(), id, pago({ monto: '120000.00', ...DE_120 }));
      });
      sinFuga(r, 200, 'lo otro');
      if (sale.estado !== 200) niega(sale, 409, 'salida.saldo_pendiente');
      else if (!pase) expect(cuentas).toEqual([0]);
    }
  });

  it('anular el pago o devolver lo que sobra: una cuenta a favor nunca sale', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { id, pagoId } = await h.pagada(alguien());
      const agua = await consumido(alguien(), id);
      sinFuga(await pagarCuenta(alguien(), id, 1, '5000.00'), 200, 'pagar el agua');
      if (i % 2) sinFuga(await anular(jefa(), id, 'consumos', agua), 200, 'sobra');
      const cinco = devolucion({ monto: '5000.00', aFavorVisto: '5000.00' });
      const { sale, r, cuentas } = await cruce(i, id, () =>
        i % 2 ? devolver(jefa(), id, cinco) : anular(jefa(), id, 'pagos', pagoId),
      );
      sinFuga(r, 200, 'lo otro');
      if (i % 2) {
        expect(cuentas).toEqual([0]);
        if (sale.estado !== 200) niega(sale, 409, 'salida.saldo_a_favor');
      } else if (sale.estado !== 200) niega(sale, 409, 'salida.saldo_pendiente');
    }
  });
});

it('a una le sobra lo que otra debe: suman cero y no sale', async () => {
  const { id } = await h.pagada(alguien());
  const [una, otra] = [await consumido(alguien(), id), await consumido(alguien(), id)];
  await repartida(alguien(), id, 0, [otra, 0, 100]);
  sinFuga(await pagarCuenta(alguien(), id, 1, '5000.00'), 200, 'la primera');
  sinFuga(await anular(jefa(), id, 'consumos', una), 200, 'anular lo pagado');
  const r = await ver(alguien(), id);
  expect([r.json?.saldo, saldos(r)]).toEqual(['0.00', [-5000, 5000]]);
  niega(await salir(alguien(), id), 409, 'salida.saldo_pendiente');
  sinFuga(await pagarCuenta(alguien(), id, 2, '5000.00'), 200, 'la segunda');
  niega(await salir(alguien(), id), 409, 'salida.saldo_a_favor');
  const sobra = devolucion({ monto: '5000.00', aFavorVisto: '5000.00' });
  sinFuga(await devolver(jefa(), id, sobra), 200, 'devolver');
  await salio(alguien(), id);
});

it('después del check-out: ni consumos, ni anularlos, ni repartir, ni fechas, ni check-in, ni cancelar', async () => {
  const { id, habitacionId, llegadaId, pagoId } = await h.pagada(alguien());
  const agua = await consumido(alguien(), id);
  sinFuga(await pagarCuenta(alguien(), id, 1, '5000.00'), 200, 'agua');
  const salidaId = await salio(alguien(), id);
  for (const quien of [alguien(), jefa()]) {
    niega(await cargar(quien, id, consumo()), 409, CERRADA);
    niega(await anular(quien, id, 'consumos', agua), 409, CERRADA);
    niega(await repartir(quien, id, 0, [agua, 0, 100]), 409, CERRADA);
    const cambio = cuerpo(habitacionId, [-1, 1], { versionVista: 3, totalVisto: '240000.00' });
    niega(await mover(quien, id, cambio), 409, 'reserva.ya_salio');
    niega(await deshacer(quien, id, llegadaId), 409, 'reserva.ya_salio');
    expect((await cancelar(quien, id)).estado).toBe(409);
    const demas = pago({ monto: '1.00', saldoVisto: '1.00' });
    niega(await pagar(quien, id, demas), 409, 'folio.saldo_cambio');
    const nada = devolucion({ monto: '1.00', aFavorVisto: '1.00' });
    expect([403, 409]).toContain((await devolver(quien, id, nada)).estado);
  }
  // Anular el pago es de quien puede, y entonces vuelve a deber; no deshace la salida.
  sinFuga(await anular(alguien(), id, 'pagos', pagoId), 403, 'recepción no anula pagos');
  const r = await anular(jefa(), id, 'pagos', pagoId);
  sinFuga(r, 200, 'jefa');
  expect(saldos(r)).toEqual([120_000]);
  expect((await anotado(id)).vigente).toBe(salidaId);
  // Deshecho y debiendo, no se vuelve a cerrar.
  sinFuga(await volver(alguien(), id, salidaId), 200, 'deshacer');
  niega(await salir(alguien(), id), 409, 'salida.saldo_pendiente');
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)|"estado":500/);
});
