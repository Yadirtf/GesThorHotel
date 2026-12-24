import { beforeAll, describe, expect, it } from 'vitest';
import { s } from './apoyo-habitaciones';
import { cuenta } from './apoyo-repartos';

/** Lo que la base no deja guardar al dividir una cuenta (#96). */
describe('la base no deja guardar otra cosa', () => {
  let c: Awaited<ReturnType<typeof cuenta>>;
  let ajena: Awaited<ReturnType<typeof cuenta>>;
  beforeAll(async () => {
    [c, ajena] = [await cuenta(), await cuenta()];
  });
  const guardar = (porcentajes: string, version = 1, consumo: string | null = null) =>
    s.admin.pool.query(
      `INSERT INTO repartos_folio (empresa_id, sede_id, reserva_id, version, consumo_id, porcentajes)
       SELECT empresa_id, sede_id, id, $2, $3, $4::smallint[] FROM reservas WHERE id = $1`,
      [c.id, version, consumo, porcentajes],
    );

  it.each([
    ...['{50,50}', '{}', '{100,0,0,0,0,0}', '{50,49,0,0,0}', '{150,-50,0,0,0}'],
    ...['{100,NULL,0,0,0}', '{{100},{0},{0},{0},{0}}', '[0:4]={100,0,0,0,0}'],
  ])('%s: no', async (porcentajes) => {
    await expect(guardar(porcentajes)).rejects.toMatchObject({ code: '23514' });
  });

  it('ni la versión 0, ni un consumo de otra reserva, ni el mismo cargo dos veces', async () => {
    const mitades = '{50,50,0,0,0}';
    await expect(guardar(mitades, 0)).rejects.toMatchObject({ code: '23514' });
    await expect(guardar(mitades, 1, ajena.agua)).rejects.toMatchObject({ code: '23503' });
    await guardar(mitades);
    await expect(guardar(mitades)).rejects.toMatchObject({ code: '23505' });
  });

  it('un consumo no es de una cuenta, y ninguna pasa de la 5', async () => {
    const anotar = (tipo: string, concepto: string | null, medio: string | null, n: number) =>
      s.admin.pool.query(
        `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio, cuenta)
         SELECT empresa_id, sede_id, gen_random_uuid(), id, $2, 1000, $3, $4, $5 FROM reservas WHERE id = $1`,
        [c.id, tipo, concepto, medio, n],
      );
    await expect(anotar('consumo', 'Agua', null, 2)).rejects.toMatchObject({ code: '23514' });
    for (const n of [0, 6]) {
      await expect(anotar('pago', null, 'nequi', n)).rejects.toMatchObject({ code: '23514' });
    }
  });

  it('la API anterior, que no manda la cuenta, anula en la del original', async () => {
    const { rows } = await s.admin.pool.query<{ id: string }>(
      `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, medio, cuenta)
       SELECT empresa_id, sede_id, gen_random_uuid(), id, 'pago', 1000, 'nequi', 3 FROM reservas WHERE id = $1
       RETURNING id`,
      [c.id],
    );
    const anulado = await s.admin.pool.query<{ cuenta: number }>(
      `INSERT INTO movimientos_folio
         (empresa_id, sede_id, id, reserva_id, tipo, monto, medio, anula_id, motivo)
       SELECT empresa_id, sede_id, gen_random_uuid(), id, 'pago', -1000, 'nequi', $2, 'repetido'
         FROM reservas WHERE id = $1 RETURNING cuenta`,
      [c.id, rows[0]?.id],
    );
    expect(anulado.rows).toEqual([{ cuenta: 3 }]);
  });
});
