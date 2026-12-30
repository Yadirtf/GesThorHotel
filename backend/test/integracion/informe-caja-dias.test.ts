import { describe, expect, it } from 'vitest';
import { alguien, conCaja, conteo, dicho } from './apoyo-caja';
import { noche } from './apoyo-cierre';
import { anular, cerrar, pagar } from './apoyo-cobros';
import { hotelNuevo, s } from './apoyo-habitaciones';
import { abiertaEl, cajas, de, informes, porDevolver, resumen } from './apoyo-informe-caja';
import { cuenta } from './apoyo-repartos';
import { hotel, tipoCon } from './apoyo-reservas';

/** De qué día es cada caja, las páginas y cuánto tarda un mes (#110). */
const cerrada = async (...pedido: Parameters<typeof cerrar>) => {
  expect(dicho(await cerrar(...pedido))).toBe('cerrada');
};

describe('de qué día es una caja', () => {
  it('del día en que se abrió, que termina a las 5:00', async () => {
    const [antes, despues] = [await conCaja(), await conCaja()];
    for (const { quien, turnoId } of [antes, despues]) await cerrada(quien, turnoId);
    await abiertaEl(antes.turnoId, `${noche(-40)}T04:59:59.999-05:00`);
    await abiertaEl(despues.turnoId, `${noche(-40)}T05:00:00-05:00`);
    const deEse = async (n: number) =>
      (await cajas(noche(n), noche(n))).turnos.map((t) => t.turno.id);
    expect(await deEse(-41)).toEqual([antes.turnoId]);
    expect(await deEse(-40)).toEqual([despues.turnoId]);
    expect((await resumen(noche(-41), noche(-40))).personas).toHaveLength(2);
  });

  it('la que sigue abierta se dice también en los días de después, y la de después no', async () => {
    const { quien, turnoId } = await conCaja();
    await abiertaEl(turnoId, `${noche(-70)}T12:00:00-05:00`);
    const abiertas = async (n: number) => (await resumen(noche(n), noche(n))).abiertas;
    const desde = new Date(`${noche(-70)}T12:00:00-05:00`);
    expect(await abiertas(-60)).toEqual({ cuantas: 1, desde });
    expect(await abiertas(-71)).toEqual({ cuantas: 0, desde: null });
    await cerrada(quien, turnoId);
    expect((await abiertas(-60)).cuantas).toBe(0);
  });

  it('anular algo de antes cambia aquel informe, y en este se dice quién lo hizo', async () => {
    const { quien, turnoId } = await conCaja();
    const c = await cuenta();
    const pagoId = await pagar(quien, c);
    await cerrada(quien, turnoId, conteo({ efectivo: 100_000n }));
    await abiertaEl(turnoId, `${noche(-80)}T12:00:00-05:00`);
    const otra = await alguien();
    expect((await anular(otra, c, pagoId)).ok).toBe(true);
    const [vieja, hoy] = [await resumen(noche(-80), noche(-80)), await resumen(noche(0), noche(0))];
    expect(de(vieja.medios, 'efectivo')).toBe('100000 0 0 -100000 0 0 0');
    expect(vieja.anuladoDeAntes).toEqual([]);
    expect(hoy.anuladoDeAntes).toMatchObject([{ persona: { nombre: otra.cuentaId }, cuantas: 1 }]);
  });

  it('devolver después de que le anularon su pago no es señal; si se lo anulan después, sí', async () => {
    for (const antes of [true, false]) {
      const { quien, turnoId } = await conCaja();
      const beto = await conCaja();
      const c = await porDevolver();
      const suyo = await pagar(quien, c, { monto: 1_000n });
      const quitar = async () => {
        expect((await anular(beto.quien, c, suyo)).ok).toBe(true);
      };
      if (antes) await quitar();
      const visto = antes ? 245_001n : 244_001n;
      await pagar(beto.quien, c, { monto: visto, visto });
      await c.cancelar();
      await c.devolver(quien, 1_000n, 240_000n, 'tarjeta');
      const efectivo = antes ? 0n : 1_000n;
      await cerrada(quien, turnoId, conteo({ efectivo, tarjeta: -1_000n }));
      if (!antes) await quitar();
      const vista = (await cajas(noche(0), noche(0))).turnos.find((t) => t.turno.id === turnoId);
      expect(vista?.devolucionesDeQuienCobro, String(antes)).toBe(antes ? 0 : 1);
    }
  });

  it('de 30 en 30, sin repetir ni saltar', async () => {
    const { quien, turnoId } = await conCaja();
    await cerrada(quien, turnoId);
    await s.admin.pool.query(
      `SET session_replication_role = replica;
       INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, abierto_en, base, cerrado_por, cerrado_en)
       SELECT empresa_id, sede_id, gen_random_uuid(), abierto_por, '${noche(-50)}T12:00:00-05:00', 0, abierto_por, now()
         FROM turnos_caja, generate_series(1, 65) WHERE id = '${turnoId}';
       SET session_replication_role = DEFAULT`,
    );
    const vistos: string[] = [];
    const fechas = { desde: noche(-50), hasta: noche(-50) };
    let cursor: Parameters<typeof informes.turnos>[2] = null;
    for (let n = 0; n < 3; n += 1) {
      const r = await informes.turnos(hotel.centro, fechas, cursor);
      if (!r.ok) throw new Error(r.error.codigo);
      vistos.push(...r.valor.turnos.map((t) => t.turno.id));
      cursor = r.valor.siguiente;
    }
    expect(cursor).toBeNull();
    expect([vistos.length, new Set(vistos).size]).toEqual([65, 65]);
    expect((await resumen(noche(-50), noche(-50))).personas).toMatchObject([{ turnos: 65 }]);
  });
});

/** 31 días de tres cajas y 60 pagos en cada una, con una de cada diez reservas devuelta por quien cobró. */
const SEMBRAR_MES = `
  WITH sin_disparadores AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS rol),
  t AS MATERIALIZED (
    SELECT h.empresa_id, h.sede_id, h.tipo_id, gen_random_uuid() AS id, m.cuenta_id,
           $2::timestamptz + make_interval(days => d, hours => 8 * k) AS abierto, d * 3 + k AS n
      FROM (SELECT * FROM habitaciones WHERE empresa_id = $1 LIMIT 1) h, miembros m,
           generate_series(0, 30) d, generate_series(0, 2) k, sin_disparadores
     WHERE m.empresa_id = $1 AND rol = 'replica'),
  tu AS (
    INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, abierto_en, base, cerrado_por, cerrado_en)
    SELECT empresa_id, sede_id, id, cuenta_id, abierto, 0, cuenta_id, abierto + interval '8 hours' FROM t),
  po AS (
    INSERT INTO politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida, recibe_ninos, recibe_mascotas)
    SELECT DISTINCT empresa_id, sede_id, 1, time '15:00', time '12:00', true, false FROM t ON CONFLICT DO NOTHING),
  r AS MATERIALIZED (
    SELECT t.*, gen_random_uuid() AS reserva_id, i, 5000 + t.n * 60 + i AS numero FROM t, generate_series(1, 60) i),
  re AS (
    INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
    SELECT empresa_id, sede_id, reserva_id, numero, tipo_id, 1, 1 FROM r)
  INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, medio, turno_id, registrado_en)
  SELECT empresa_id, sede_id, gen_random_uuid(), reserva_id, 'pago', 100000,
         (ARRAY['efectivo', 'tarjeta', 'nequi', 'transferencia'])[1 + i % 4], id, abierto FROM r
   UNION ALL
  SELECT empresa_id, sede_id, gen_random_uuid(), reserva_id, 'pago', -100000, 'efectivo', id, abierto + interval '1 hour'
    FROM r WHERE i % 10 = 0`;

it('un mes de un hotel lleno, en menos de un segundo', async () => {
  const grande = await hotelNuevo();
  await tipoCon(1, grande.centro);
  const { rowCount } = await s.admin.pool.query(SEMBRAR_MES, [
    ...[grande.empresaId, `${noche(-60)}T06:00:00-05:00`],
  ]);
  expect(rowCount).toBe(93 * 66);
  await s.admin.pool.query('ANALYZE movimientos_folio, turnos_caja');
  const medir = async <T>(trabajo: () => Promise<T>) => {
    const inicio = performance.now();
    const r = await trabajo();
    expect(performance.now() - inicio).toBeLessThan(1_000);
    return r;
  };
  const vista = await medir(() => resumen(noche(-60), noche(-30), grande.centro));
  expect(de(vista.medios, 'efectivo')).toBe('139500000 0 55800000 0 83700000 0 0');
  expect(vista.personas).toMatchObject([{ turnos: 93 }]);
  const { turnos } = await medir(() => cajas(noche(-60), noche(-30), grande.centro));
  expect(turnos.map((t) => t.devolucionesDeQuienCobro)).toEqual(Array(30).fill(6));
});
