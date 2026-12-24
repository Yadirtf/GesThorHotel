import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { administradoras, anular, quitarAdministradoras } from './apoyo-anular';
import {
  cajaDe,
  cerrada,
  cerrar,
  conCaja,
  conteo,
  explicada,
  guardada,
  limpiarCajas,
  listar,
  niega,
  sinFuga,
  sinTocarCajas,
  uno,
} from './apoyo-caja';
import { cancelar, condiciones } from './apoyo-cambios';
import { devolucion, devolver } from './apoyo-devolver';
import { cargar, consumo, desdeHoy, pagar, pago, sinAnotar } from './apoyo-folios';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Cargarle dinero a la caja de otro o cambiar una ya cerrada (#97, ADR-0030 puntos 2 y 5). */
const { sedeId, sedeSinRol: playa } = inject('entorno').hotelA;
let ana: Empleado;
let bea: Empleado;
let jefa: Empleado;
let deAna: string;
let deBea: string;
let tipoId: string;

usarIpsDesde(28160);
beforeAll(async () => {
  await limpiarCajas();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 10));
  [ana, bea] = (await recepcionistas(2)) as [Empleado, Empleado];
  jefa = (await administradoras(1))[0]!;
  deAna = await conCaja(ana.llamar);
  deBea = await conCaja(bea.llamar);
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarCajas();
});
const arqueoDe = async (llamar: Llamar, id: string) =>
  ((await uno(llamar, id)).json?.cierre as { arqueo: object[] }).arqueo;

it('mandar la caja en el pago, el consumo, la anulación o la devolución: 400', async () => {
  const reserva = await desdeHoy(ana.llamar, tipoId);
  const mio = pago({ monto: '10000.00' });
  sinFuga(await pagar(ana.llamar, reserva, mio), 200, 'pagar');
  await sinAnotar(async () => {
    for (const llave of ['turnoId', 'turno_id', 'cajaId', 'abiertoPor', 'usuarioId']) {
      const de = { [llave]: deBea };
      const otro = pago({ monto: '1000.00', saldoVisto: '230000.00', ...de });
      sinFuga(await pagar(ana.llamar, reserva, otro), 400, `pago ${llave}`);
      sinFuga(await cargar(ana.llamar, reserva, consumo(de)), 400, `consumo ${llave}`);
      sinFuga(await devolver(ana.llamar, reserva, devolucion(de)), 400, `devolución ${llave}`);
      const motivada = { motivo: 'repetido', ...de };
      const r = await anular(jefa.llamar, reserva, 'pagos', mio.movimientoId, motivada);
      sinFuga(r, 400, `anulación ${llave}`);
    }
  });
  expect(await cajaDe(mio.movimientoId)).toBe(deAna);
});

it('cada pago va a la caja de quien lo recibe, y repetirlo no lo pasa a la de otro', async () => {
  const reserva = await desdeHoy(bea.llamar, tipoId);
  const [suyo, agua] = [pago({ monto: '20000.00' }), consumo()];
  sinFuga(await pagar(bea.llamar, reserva, suyo), 200, 'de Bea');
  await sinTocarCajas(async () => {
    sinFuga(await pagar(ana.llamar, reserva, suyo), 200, 'Ana lo repite');
    sinFuga(await cargar(ana.llamar, reserva, agua), 200, 'consumo');
  });
  expect(await cajaDe(suyo.movimientoId)).toBe(deBea);
  expect(await cajaDe(agua.movimientoId)).toBeNull();
  // Quien no tiene caja no usa la de nadie, ni la que tiene en otra sede.
  const dueno = await como('dueno');
  const enPlaya = await conCaja(await como('dueno', 'hotelA', playa));
  const sinCaja = pago({ monto: '1000.00', saldoVisto: '225000.00' });
  sinFuga(await pagar(dueno, reserva, sinCaja), 200, 'sin caja');
  expect(await cajaDe(sinCaja.movimientoId)).toBeNull();
  expect(enPlaya).not.toBe(deBea);
});

it('anular un pago ajeno descuenta la caja que lo recibió, no la de quien anula', async () => {
  const deJefa = await conCaja(jefa.llamar);
  const reserva = await desdeHoy(ana.llamar, tipoId);
  const malo = pago({ monto: '9000.00', medio: 'tarjeta' });
  sinFuga(await pagar(ana.llamar, reserva, malo), 200, 'pagar');
  sinFuga(await anular(ana.llamar, reserva, 'pagos', malo.movimientoId), 403, 'recepción');
  sinFuga(await anular(jefa.llamar, reserva, 'pagos', malo.movimientoId), 200, 'anular');
  expect(await cajaDe(malo.movimientoId, 'anula_id')).toBe(deAna);
  expect(cerrada(await cerrar(jefa.llamar, deJefa))).toBe(true);
});

it('anular un pago de una caja cerrada no cambia el cierre: se dice aparte y una sola vez', async () => {
  const [eva] = (await recepcionistas(1)) as [Empleado];
  const id = await conCaja(eva.llamar);
  const reserva = await desdeHoy(eva.llamar, tipoId);
  const p = pago({ monto: '30000.00' });
  sinFuga(await pagar(eva.llamar, reserva, p), 200, 'pagar');
  const contado = conteo({ efectivo: '80000.00' });
  expect(cerrada(await cerrar(eva.llamar, id, contado))).toBe(true);
  const cierre = await guardada(id);
  // Con otra caja ya abierta: lo anulado no puede caer en la nueva.
  const nueva = await conCaja(eva.llamar);
  for (let i = 0; i < 2; i += 1)
    sinFuga(await anular(jefa.llamar, reserva, 'pagos', p.movimientoId), 200, 'anular');
  expect(await cajaDe(p.movimientoId, 'anula_id')).toBe(id);
  expect(await guardada(id)).toEqual(cierre);
  expect((await arqueoDe(eva.llamar, id))[0]).toMatchObject({
    ...{ esperado: '80000.00', contado: '80000.00', diferencia: '0.00', motivo: null },
    anuladoDespues: '-30000.00',
  });
  expect(cerrada(await cerrar(eva.llamar, id, contado)), 'reintento').toBe(true);
  niega(await cerrar(eva.llamar, id), 409, 'caja.ya_cerrada');
  expect(cerrada(await cerrar(eva.llamar, nueva)), 'la nueva no cambió').toBe(true);
});

it('una devolución sale de la caja de quien la entrega, aunque la deje por debajo de cero', async () => {
  const reserva = await desdeHoy(bea.llamar, tipoId);
  sinFuga(await pagar(bea.llamar, reserva, pago({ medio: 'nequi' })), 200, 'pagar');
  sinFuga(await cancelar(bea.llamar, reserva, '48000.00'), 200, 'cancelar');
  const [luz] = (await administradoras(1)) as [Empleado];
  const suya = await conCaja(luz.llamar);
  const d = devolucion();
  sinFuga(await devolver(luz.llamar, reserva, d), 200, 'devolver');
  expect(await cajaDe(d.movimientoId)).toBe(suya);
  const vacio = conteo({ efectivo: '0.00' });
  const r = await cerrar(luz.llamar, suya, vacio);
  expect(r.json?.diferencias).toEqual([{ medio: 'efectivo', valor: '142000.00' }]);
  const motivo = [explicada('efectivo', '142000.00', 'otro-turno')];
  expect(cerrada(await cerrar(luz.llamar, suya, vacio, motivo))).toBe(true);
  // Anulada después: vuelve a subir, sin tocar el cierre.
  sinFuga(await anular(jefa.llamar, reserva, 'pagos', d.movimientoId), 200, 'anular devolución');
  expect((await arqueoDe(luz.llamar, suya))[0]).toMatchObject({
    ...{ esperado: '-142000.00', contado: '0.00', anuladoDespues: '192000.00' },
  });
});

it('quien supervisa cierra la de otro y queda su nombre; en otra sede no aparece', async () => {
  const r = await cerrar(jefa.llamar, deAna, conteo({ efectivo: '60000.00' }));
  expect(cerrada(r)).toBe(true);
  expect((await guardada(deAna))?.cerradoPor).toBe(jefa.cuentaId);
  expect(r.json?.turno).toMatchObject({ propia: false, persona: { miembroId: ana.miembroId } });
  expect((r.json?.turno as { cierre: object }).cierre).toHaveProperty('cerradaPor');
  const enOtra = await listar(conToken((await administradoras(1))[0]!.token, sedeId));
  expect(enOtra.texto).toContain(deAna);
  expect((await listar(await como('dueno', 'hotelA', playa))).texto).not.toContain(deAna);
});
