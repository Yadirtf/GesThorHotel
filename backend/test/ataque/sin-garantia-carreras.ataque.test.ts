import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { administradoras, anular, quitarAdministradoras } from './apoyo-anular';
import { cancelar } from './apoyo-cambios';
import { limpiarFolios, pagar, pago, sinFuga, turnos } from './apoyo-folios';
import { vendido } from './apoyo-grupos';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** La lista de reservas sin anticipo (#94) frente a pagos, anulaciones y cancelaciones, seguidas y a la vez. */
const LISTA = '/api/v1/folios/sin-garantia';
const marca = registroDesde().length;
let personal: Empleado[];
let jefas: Empleado[];
let tipoId: string;
const quien = turnos(() => personal);
const jefa = turnos(() => jefas);

usarIpsDesde(23040);
beforeAll(async () => {
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 50));
  personal = await recepcionistas(10);
  jefas = await administradoras(3);
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

async function faltan(): Promise<string[]> {
  const r = await quien()('GET', LISTA);
  sinFuga(r, 200, 'lista');
  return (r.json!.reservas as { reservaId: string }[]).map(({ reservaId }) => reservaId);
}
const suelta = async () => (await vendida(quien(), tipoId)).p.reservaId;
const pareja = async () => (await vendido(quien(), tipoId, 2)).ids as [string, string];
const abono = (cambios = {}) => pago({ monto: '1000.00', ...cambios });
/** Paga y devuelve el id del pago. */
async function paga(id: string, cambios = {}): Promise<string> {
  const p = abono(cambios);
  sinFuga(await pagar(quien(), id, p), 200, 'pagar');
  return p.movimientoId;
}
const canceladaEnBase = async (id: string): Promise<boolean> =>
  (await consultar('SELECT 1 FROM cancelaciones WHERE reserva_id = $1', [id])).length > 0;

describe('anular y volver a pagar', () => {
  it('cada vuelta la saca o la devuelve, y repetir pedidos viejos no cambia nada', async () => {
    const id = await suelta();
    for (let vuelta = 0; vuelta < 3; vuelta += 1) {
      const p = abono();
      sinFuga(await pagar(quien(), id, p), 200, 'pagar');
      expect(await faltan(), `pagada ${vuelta}`).not.toContain(id);
      sinFuga(await anular(jefa(), id, 'pagos', p.movimientoId), 200, 'anular');
      expect(await faltan(), `anulada ${vuelta}`).toContain(id);
      // El reintento tardío del pago ya anulado no puede dar por asegurada la reserva.
      await pagar(quien(), id, p);
      sinFuga(await anular(jefa(), id, 'pagos', p.movimientoId), 200, 'anular otra vez');
      expect(await faltan(), `repetida ${vuelta}`).toContain(id);
    }
  });

  it('con dos pagos, anular uno no la devuelve; anular los dos sí', async () => {
    const id = await suelta();
    const uno = await paga(id);
    const otro = await paga(id, { saldoVisto: '239000.00' });
    sinFuga(await anular(jefa(), id, 'pagos', uno), 200, 'uno');
    expect(await faltan()).not.toContain(id);
    sinFuga(await anular(jefa(), id, 'pagos', otro), 200, 'otro');
    expect(await faltan()).toContain(id);
  });

  it('un pago rechazado no la asegura: cero, negativo, de más, número o saldo viejo', async () => {
    const id = await suelta();
    for (const [cambios, estado] of [
      [{ monto: '0.00' }, 400],
      [{ monto: '-1000.00' }, 400],
      [{ monto: '0.001' }, 400],
      [{ monto: 1000 }, 400],
      [{ monto: '1e3' }, 400],
      [{ monto: '240000.01' }, 400],
      [{ monto: '240001.00' }, 409],
      [{ saldoVisto: '1.00' }, 409],
    ] as const)
      sinFuga(await pagar(quien(), id, abono(cambios)), estado, JSON.stringify(cambios));
    expect(await faltan()).toContain(id);
    await paga(id, { monto: '1.00' });
    expect(await faltan(), 'cualquier monto la quita (ADR-0024)').not.toContain(id);
  });
});

describe('la hermana que pagó', () => {
  it('al cancelarla, la otra vuelve a la lista; anular el pago también', async () => {
    const [una, otra] = await pareja();
    const movimientoId = await paga(una);
    const cubiertas = await faltan();
    for (const id of [una, otra]) expect(cubiertas).not.toContain(id);
    sinFuga(await anular(jefa(), una, 'pagos', movimientoId), 200, 'anular');
    expect(await faltan()).toEqual(expect.arrayContaining([una, otra]));
    await paga(una);
    sinFuga(await cancelar(quien(), una), 200, 'cancelar');
    const lista = await faltan();
    expect(lista).toContain(otra);
    expect(lista).not.toContain(una);
  });

  it('lo que pagó una de otro grupo, o una suelta, no cubre a nadie más', async () => {
    const [una, otra] = await pareja();
    const [ajena] = await pareja();
    await paga(ajena);
    await paga(await suelta());
    expect(await faltan()).toEqual(expect.arrayContaining([una, otra]));
  });
});

describe('a la vez', () => {
  it('pagar una y cancelarla: la hermana queda cubierta solo si la que pagó sigue en pie', async () => {
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const [una, otra] = await pareja();
      const [pagada, cancelada, ...leidas] = await Promise.all([
        pagar(quien(), una, abono()),
        cancelar(quien(), una),
        ...Array.from({ length: 4 }, () => quien()('GET', LISTA)),
      ]);
      for (const r of [pagada, cancelada]) expect([200, 409], r.texto).toContain(r.estado);
      for (const r of leidas) sinFuga(r, 200, 'leer a la vez');
      const lista = await faltan();
      if (await canceladaEnBase(una)) {
        expect(lista, 'cancelada').not.toContain(una);
        expect(lista, 'hermana de la cancelada').toContain(otra);
      } else for (const id of [una, otra]) expect(lista, 'pagada').not.toContain(id);
    }
  });

  it('pagar una y cancelar la otra: la cancelada no sale y la pagada tampoco', async () => {
    for (let vuelta = 0; vuelta < 4; vuelta += 1) {
      const [una, otra] = await pareja();
      const [p, c] = await Promise.all([pagar(quien(), una, abono()), cancelar(quien(), otra)]);
      sinFuga(p, 200, 'pagar');
      sinFuga(c, 200, 'cancelar');
      const lista = await faltan();
      for (const id of [una, otra]) expect(lista).not.toContain(id);
    }
  });

  it('el mismo pago ocho veces y su anulación ocho veces: queda sin anticipo', async () => {
    const id = await suelta();
    const p = abono({ movimientoId: randomUUID() });
    const pagos = await Promise.all(Array.from({ length: 8 }, () => pagar(quien(), id, p)));
    for (const r of pagos) sinFuga(r, 200, 'mismo pago');
    expect(await faltan()).not.toContain(id);
    const fuera = await Promise.all(
      Array.from({ length: 8 }, () => anular(jefa(), id, 'pagos', p.movimientoId)),
    );
    for (const r of fuera) sinFuga(r, 200, 'misma anulación');
    expect(await faltan()).toContain(id);
  });

  it('ni un bloqueo mutuo ni una traza en el registro', () => {
    expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|movimientos_folio|"level":(50|60)/);
  });
});
