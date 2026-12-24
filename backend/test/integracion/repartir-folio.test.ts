import { describe, expect, it } from 'vitest';
import { s } from './apoyo-habitaciones';
import { hotel } from './apoyo-reservas';
import { cuenta, f, otra, saldos } from './apoyo-repartos';

/** Dividir la cuenta sobre la base real (#96): carreras y cuentas grandes. */
const guardados = async (id: string) => {
  const { rows } = await s.admin.pool.query<{ filas: number; eventos: number }>(
    `SELECT (SELECT count(*)::int FROM repartos_folio WHERE reserva_id = $1) AS filas,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE tipo = 'folios.cuenta-repartida' AND carga ->> 'reservaId' = $1::text) AS eventos`,
    [id],
  );
  return rows[0];
};

describe('dividir la cuenta', () => {
  it('manda el último reparto de cada cargo, y los anteriores quedan', async () => {
    const c = await cuenta();
    expect(saldos(await c.repartir(0, { hospedaje: [0, 100], [c.agua]: [50, 50] }))).toBe(
      '2501.00 y 242500.00',
    );
    const r = await c.repartir(1, { hospedaje: [50, 50] });
    expect(saldos(r)).toBe('122501.00 y 122500.00');
    expect(await f.consultar.ejecutar(hotel.centro, c.id, false)).toEqual(r);
    expect(await guardados(c.id)).toEqual({ filas: 3, eventos: 2 });
  });

  it('seis veces el mismo pedido a la vez: un reparto', async () => {
    const c = await cuenta();
    const r = await Promise.all(
      [f, otra, f, otra, f, otra].map((i) => c.repartir(0, { hospedaje: [0, 100] }, i)),
    );
    expect(new Set(r.map(saldos))).toEqual(new Set(['5001.00 y 240000.00']));
    expect(await guardados(c.id)).toEqual({ filas: 1, eventos: 1 });
  });

  it('dos repartos distintos a la vez: gana uno', async () => {
    const c = await cuenta();
    const r = await Promise.all([
      c.repartir(0, { hospedaje: [0, 100] }),
      c.repartir(0, { hospedaje: [50, 50] }, otra),
    ]);
    expect(r.map(saldos)).toContain('folio.reparto_cambio');
    expect(await guardados(c.id)).toEqual({ filas: 1, eventos: 1 });
  });

  it('un pago y un reparto a la vez nunca dejan a nadie a favor', async () => {
    for (let n = 0; n < 4; n += 1) {
      const c = await cuenta();
      const [p, r] = await Promise.all([
        c.pagar(1, 245_001n, 245_001n),
        c.repartir(0, { hospedaje: [0, 100] }, otra),
      ]);
      expect([
        '0.00 / folio.reparto_deja_a_favor',
        'folio.saldo_cambio / 5001.00 y 240000.00',
      ]).toContain(`${saldos(p)} / ${saldos(r)}`);
    }
  });

  it('anular un pago le devuelve la deuda a su cuenta', async () => {
    const c = await cuenta();
    await c.repartir(0, { hospedaje: [0, 100] });
    const pagado = await c.pagar(2, 240_000n, 240_000n);
    expect(saldos(pagado)).toBe('5001.00 y 0.00');
    const pago = pagado.ok ? pagado.valor.movimientos.at(-1) : undefined;
    const r = await f.anular.ejecutar(
      hotel.centro,
      c.id,
      { movimientoId: pago?.id ?? '', tipo: 'pago', motivo: 'repetido' },
      { autoriza: true, tambienPropios: true },
    );
    expect(saldos(r)).toBe('5001.00 y 240000.00');
  });

  it('anular y repartir el mismo consumo a la vez: vale cualquiera de los dos órdenes', async () => {
    for (let n = 0; n < 4; n += 1) {
      const c = await cuenta();
      const [a, r] = await Promise.all([
        f.anular.ejecutar(
          hotel.centro,
          c.id,
          { movimientoId: c.agua, tipo: 'consumo', motivo: 'repetido' },
          { autoriza: true, tambienPropios: true },
        ),
        c.repartir(0, { [c.agua]: [0, 100] }, otra),
      ]);
      expect(saldos(a)).toBe('240000.00');
      expect(['folio.ya_anulado', '240000.00 y 5001.00']).toContain(saldos(r));
    }
  });

  it('cancelada después de dividirla, el cobro lo paga quien pagaba el hospedaje', async () => {
    const c = await cuenta();
    await c.repartir(0, { hospedaje: [0, 100] });
    await s.admin.pool.query(
      `INSERT INTO cancelaciones (empresa_id, sede_id, reserva_id, motivo, penalidad)
       SELECT empresa_id, sede_id, id, 'huesped', 48000 FROM reservas WHERE id = $1`,
      [c.id],
    );
    expect(saldos(await f.consultar.ejecutar(hotel.centro, c.id, false))).toBe(
      '5001.00 y 48000.00',
    );
  });

  it('los 400 consumos y el hospedaje en un solo pedido: 401 filas y un evento', async () => {
    const c = await cuenta();
    const { rows } = await s.admin.pool.query<{ id: string }>(
      `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto)
       SELECT empresa_id, sede_id, gen_random_uuid(), id, 'consumo', 1000, 'Agua'
         FROM reservas, generate_series(1, 399) WHERE id = $1 RETURNING id`,
      [c.id],
    );
    const todos = ['hospedaje', c.agua, ...rows.map((fila) => fila.id)];
    const r = await c.repartir(0, Object.fromEntries(todos.map((t) => [t, [0, 100]])));
    expect(saldos(r)).toBe('0.00 y 644001.00');
    expect(await guardados(c.id)).toEqual({ filas: 401, eventos: 1 });
  });

  it('desde otra sede no existe', async () => {
    const c = await cuenta();
    const r = await f.repartir.ejecutar(hotel.playa, c.id, {
      versionVista: 0,
      cargos: [{ consumoId: null, porcentajes: [0, 100] }],
    });
    expect(saldos(r)).toBe('folio.reserva_no_encontrada');
  });
});
