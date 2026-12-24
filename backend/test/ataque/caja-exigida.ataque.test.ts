import { afterAll, beforeAll, expect, it } from 'vitest';
import { administradoras, anular, quitarAdministradoras } from './apoyo-anular';
import { cajaDe, cerrada, cerrar, conCaja, conteo, niega, sinFuga } from './apoyo-caja';
import { cancelar, condiciones } from './apoyo-cambios';
import { devolucion, devolverSinAbrir as devolver } from './apoyo-devolver';
import {
  limpiarFolios,
  cargar,
  desdeHoy,
  pago,
  pagarSinAbrir as pagar,
  sinAnotar,
} from './apoyo-folios';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Mover dinero sin que ninguna caja lo cuente, o borrar lo que uno mismo recibió (#97, ADR-0030). */
const CERRADA = 'folio.caja_cerrada';
const PROPIO = 'folio.anular_propio';
const MEDIOS = ['efectivo', 'tarjeta', 'nequi', 'transferencia'];
let ana: Empleado;
let bea: Empleado;
let jefa: Empleado;
let otraJefa: Empleado;
let tipoId: string;

usarIpsDesde(28928);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 8));
  [ana, bea] = (await recepcionistas(2)) as [Empleado, Empleado];
  [jefa, otraJefa] = (await administradoras(2)) as [Empleado, Empleado];
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

it('sin caja no entra dinero por ningún medio, tampoco de quien manda; el consumo sí', async () => {
  const reserva = await desdeHoy(ana.llamar, tipoId);
  await conCaja(bea.llamar);
  await sinAnotar(async () => {
    for (const medio of MEDIOS)
      niega(await pagar(ana.llamar, reserva, pago({ medio })), 409, CERRADA, medio);
    for (const llamar of [jefa.llamar, await como('dueno')])
      niega(await pagar(llamar, reserva), 409, CERRADA);
  });
  sinFuga(await cargar(ana.llamar, reserva), 200, 'consumo');
});

it('cerrada otra vez, el pago nuevo no entra y repetir el que ya entró no lo duplica', async () => {
  const reserva = await desdeHoy(ana.llamar, tipoId);
  const id = await conCaja(ana.llamar);
  const ya = pago({ monto: '10000.00' });
  sinFuga(await pagar(ana.llamar, reserva, ya), 200, 'pagar');
  expect(cerrada(await cerrar(ana.llamar, id, conteo({ efectivo: '60000.00' })))).toBe(true);
  await sinAnotar(async () => {
    sinFuga(await pagar(ana.llamar, reserva, ya), 200, 'reintento');
    const nuevo = pago({ monto: '1000.00', saldoVisto: '230000.00' });
    niega(await pagar(ana.llamar, reserva, nuevo), 409, CERRADA);
    // Con el id de uno que ya entró tampoco.
    const disfrazado = { ...nuevo, movimientoId: ya.movimientoId };
    niega(await pagar(ana.llamar, reserva, disfrazado), 409, 'folio.id_en_uso');
  });
});

it('sin caja tampoco se devuelve, y lo devuelto lo anula otra persona', async () => {
  const reserva = await desdeHoy(bea.llamar, tipoId);
  sinFuga(await pagar(bea.llamar, reserva), 200, 'pagar');
  sinFuga(await cancelar(bea.llamar, reserva, '48000.00'), 200, 'cancelar');
  const d = devolucion();
  await sinAnotar(async () => {
    niega(await devolver(otraJefa.llamar, reserva, d), 409, CERRADA);
  });
  const id = await conCaja(otraJefa.llamar);
  sinFuga(await devolver(otraJefa.llamar, reserva, d), 200, 'devolver');
  await sinAnotar(async () => {
    niega(await anular(otraJefa.llamar, reserva, 'pagos', d.movimientoId), 403, PROPIO);
  });
  sinFuga(await anular(jefa.llamar, reserva, 'pagos', d.movimientoId), 200, 'otra persona');
  expect(await cajaDe(d.movimientoId, 'anula_id')).toBe(id);
});

it('quien administra no borra lo que recibió: ni a la vez, ni con la caja cerrada', async () => {
  const reserva = await desdeHoy(jefa.llamar, tipoId);
  const id = await conCaja(jefa.llamar);
  const suyo = pago({ monto: '40000.00' });
  sinFuga(await pagar(jefa.llamar, reserva, suyo), 200, 'pagar');
  const anularSuyo = () => anular(jefa.llamar, reserva, 'pagos', suyo.movimientoId);
  await sinAnotar(async () => {
    for (const r of await Promise.all([anularSuyo(), anularSuyo(), anularSuyo()]))
      niega(r, 403, PROPIO);
  });
  expect(cerrada(await cerrar(jefa.llamar, id, conteo({ efectivo: '90000.00' })))).toBe(true);
  await sinAnotar(async () => {
    niega(await anularSuyo(), 403, PROPIO, 'cerrada');
  });
  sinFuga(await anular(otraJefa.llamar, reserva, 'pagos', suyo.movimientoId), 200, 'otra');
  // Ya anulado por otra persona, repetir el pedido no dice que falló.
  sinFuga(await anularSuyo(), 200, 'repetido');
});

it('el dueño sí anula lo que recibió, y sale de su caja', async () => {
  const dueno = await como('dueno');
  const reserva = await desdeHoy(dueno, tipoId);
  const id = await conCaja(dueno);
  const p = pago({ monto: '7000.00' });
  sinFuga(await pagar(dueno, reserva, p), 200, 'pagar');
  sinFuga(await anular(dueno, reserva, 'pagos', p.movimientoId), 200, 'anular');
  expect(await cajaDe(p.movimientoId, 'anula_id')).toBe(id);
  expect(cerrada(await cerrar(dueno, id))).toBe(true);
});
