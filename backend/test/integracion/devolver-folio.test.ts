import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { RegistrarDevolucion } from '../../src/modulos/folios/aplicacion/registrar-devolucion';
import { RepositorioFoliosPg } from '../../src/modulos/folios/infraestructura/repositorio-folios-pg';
import { cuentaDeReservaPg } from '../../src/modulos/reservas/infraestructura/cuenta-de-reserva-pg';
import { s } from './apoyo-habitaciones';
import { cuenta, f, pesos, saldos } from './apoyo-repartos';
import { hotel, otroEjecutor } from './apoyo-reservas';

/** Devolver dinero sobre la base real (#236): carreras y lo que la base no deja guardar. */
const instancia = () =>
  new RegistrarDevolucion(new RepositorioFoliosPg(otroEjecutor(), cuentaDeReservaPg), {
    ahora: () => new Date(),
  });
const [una, otra] = [instancia(), instancia()];

/** Pagó $ 245.001 en la cuenta 2 y se canceló con un cobro de $ 48.000: queda a favor. */
async function cancelada() {
  const c = await cuenta();
  await c.repartir(0, { hospedaje: [0, 100], [c.agua]: [0, 100] });
  expect(saldos(await c.pagar(2, 245_001n, 245_001n))).toBe('0.00 y 0.00');
  await s.admin.pool.query(
    `INSERT INTO cancelaciones (empresa_id, sede_id, reserva_id, motivo, penalidad)
     SELECT empresa_id, sede_id, id, 'huesped', 48000 FROM reservas WHERE id = $1`,
    [c.id],
  );
  const devolver = (monto: bigint, visto: bigint, id: string = randomUUID(), desde = una) =>
    desde.ejecutar(
      hotel.centro,
      {
        ...{ movimientoId: id, reservaId: c.id, medio: 'efectivo', cuenta: 2 },
        ...{ monto: pesos(monto), aFavorVisto: pesos(visto) },
      },
      true,
    );
  return { ...c, devolver };
}
const eventos = async (id: string) => {
  const { rows } = await s.admin.pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM plataforma.outbox
      WHERE tipo = 'folios.devolucion-registrada' AND carga ->> 'reservaId' = $1::text`,
    [id],
  );
  return rows[0]?.n;
};

describe('devolver', () => {
  it('dos personas a la vez: entra una sola', async () => {
    for (let n = 0; n < 3; n += 1) {
      const c = await cancelada();
      const r = await Promise.all([
        c.devolver(192_000n, 192_000n),
        c.devolver(192_000n, 192_000n, randomUUID(), otra),
      ]);
      expect(r.map(saldos).sort()).toEqual(['0.00 y 0.00', 'folio.a_favor_cambio']);
      expect(await eventos(c.id)).toBe(1);
    }
  });

  it('dos partes distintas a la vez: la segunda ve que cambió', async () => {
    const c = await cancelada();
    const r = await Promise.all([
      c.devolver(100_000n, 192_000n),
      c.devolver(100_000n, 192_000n, randomUUID(), otra),
    ]);
    expect(r.map(saldos).sort()).toEqual(['0.00 y -92000.00', 'folio.a_favor_cambio']);
  });

  it('el mismo pedido seis veces a la vez: un renglón y un evento', async () => {
    const c = await cancelada();
    const id = randomUUID();
    const r = await Promise.all(
      [una, otra, una, otra, una, otra].map((i) => c.devolver(100_000n, 192_000n, id, i)),
    );
    expect(new Set(r.map(saldos))).toEqual(new Set(['0.00 y -92000.00']));
    expect(await eventos(c.id)).toBe(1);
  });

  it('desde otra sede no existe', async () => {
    const c = await cancelada();
    const r = await una.ejecutar(
      hotel.playa,
      {
        ...{ movimientoId: randomUUID(), reservaId: c.id, medio: 'efectivo', cuenta: 2 },
        ...{ monto: pesos(1n), aFavorVisto: pesos(192_000n) },
      },
      true,
    );
    expect(saldos(r)).toBe('folio.reserva_no_encontrada');
  });
});

describe('anular una devolución', () => {
  it('entera, en su cuenta y una vez: la base no acepta otra cosa', async () => {
    const c = await cancelada();
    const id = randomUUID() as string;
    await c.devolver(192_000n, 192_000n, id);
    const insertar = (monto: string, medio = 'efectivo') =>
      s.admin.pool.query(
        `INSERT INTO movimientos_folio
           (empresa_id, sede_id, id, reserva_id, tipo, monto, medio, anula_id, motivo)
         SELECT empresa_id, sede_id, gen_random_uuid(), id, 'pago', $3, $4, $2, 'repetido'
           FROM reservas WHERE id = $1`,
        [c.id, id, monto, medio],
      );
    for (const malo of [insertar('-192000'), insertar('100000'), insertar('192000', 'nequi')])
      await expect(malo).rejects.toMatchObject({ code: '23514' });
    const r = await f.anular.ejecutar(
      hotel.centro,
      c.id,
      { movimientoId: id, tipo: 'pago', motivo: 'no-recibido' },
      { autoriza: true, tambienPropios: true },
    );
    expect(saldos(r)).toBe('0.00 y -192000.00');
    await expect(insertar('192000')).rejects.toMatchObject({ code: '23505' });
  });
});
