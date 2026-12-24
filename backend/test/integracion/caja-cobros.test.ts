import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { alguien, conCaja, conteo, dicho, turnoDe } from './apoyo-caja';
import { cerrar, intentar, pagar, TODO } from './apoyo-cobros';
import { cuenta, f, pesos, saldos } from './apoyo-repartos';
import { hotel } from './apoyo-reservas';

/** A qué caja va cada pago, y sin caja a ninguna (#97, ADR-0030). */
describe('a qué caja va cada pago', () => {
  it('a la de quien lo recibe; el consumo, a ninguna', async () => {
    const c = await cuenta();
    const [ana, bea] = [await conCaja(), await conCaja()];
    const deAna = await pagar(ana.quien, c, { monto: 1n });
    const deBea = await pagar(bea.quien, c, { monto: 2n, visto: TODO - 1n });
    expect(await Promise.all([deAna, deBea, c.agua].map(turnoDe))).toEqual([
      ...[ana.turnoId, bea.turnoId, null],
    ]);
  });

  it('sin caja abierta no entra dinero por ningún medio; el consumo sí se anota', async () => {
    const c = await cuenta();
    const quien = await alguien();
    for (const medio of ['efectivo', 'tarjeta', 'nequi', 'transferencia'] as const) {
      const { id, como } = await intentar(quien, c, { medio });
      expect(como).toBe('folio.caja_cerrada');
      expect(await turnoDe(id)).toBeUndefined();
    }
    const agua = { movimientoId: randomUUID() as string, reservaId: c.id, concepto: 'Otra agua' };
    const r = await f.cargar.ejecutar(quien, { ...agua, monto: pesos(1n) }, false);
    expect(saldos(r)).toBe('245002.00');
  });

  it('lo que uno recibió lo anula otra persona, también con la caja ya cerrada', async () => {
    const c = await cuenta();
    const { quien, turnoId } = await conCaja();
    const pago = await pagar(quien, c);
    const pedido = { movimientoId: pago, tipo: 'pago', motivo: 'no-recibido' } as const;
    const suyo = () =>
      f.anular.ejecutar(quien, c.id, pedido, { autoriza: true, tambienPropios: false });
    expect(saldos(await suyo())).toBe('folio.anular_propio');
    expect(dicho(await cerrar(quien, turnoId, conteo({ efectivo: 100_000n })))).toBe('cerrada');
    expect(saldos(await suyo())).toBe('folio.anular_propio');
    const r = await f.anular.ejecutar(await alguien(), c.id, pedido, {
      autoriza: true,
      tambienPropios: false,
    });
    expect(saldos(r)).toBe('245001.00');
  });

  it('tener caja en otra sede no sirve en esta', async () => {
    const playa = await conCaja(0n, hotel.playa);
    const enCentro = { ...hotel.centro, cuentaId: playa.quien.cuentaId };
    expect((await intentar(enCentro, await cuenta())).como).toBe('folio.caja_cerrada');
  });
});
