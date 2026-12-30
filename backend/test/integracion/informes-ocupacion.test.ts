import { sumarDias } from '@gesthor/dominio';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { DiasCerradosPg } from '../../src/modulos/cierre-dia/infraestructura/dias-cerrados-pg';
import { HabitacionesActivasPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-activas-pg';
import { ConsultarOcupacion } from '../../src/modulos/informes/aplicacion/consultar-ocupacion';
import { reunirLecturas } from '../../src/modulos/informes/infraestructura/reunir-lecturas';
import { NochesVendidasPg } from '../../src/modulos/reservas/infraestructura/noches-vendidas-pg';
import { noche, relojDeVerdad, vendidaAntes } from './apoyo-cierre';
import { hotelNuevo, s } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { dia, ejecutor, hotel, tipoCon } from './apoyo-reservas';
import { alojado, irse } from './apoyo-salir-antes';

/** El informe de ocupación sobre la base real (#110). */
const consultar = new ConsultarOcupacion(
  reunirLecturas(
    new NochesVendidasPg(ejecutor),
    new DiasCerradosPg(ejecutor),
    new HabitacionesActivasPg(ejecutor),
  ),
  relojDeVerdad,
);
const informe = async (desde: string, hasta: string, quien: Solicitante = hotel.centro) => {
  const leido = await consultar.ejecutar(quien, { desde, hasta });
  if (!leido.ok) throw new Error(leido.error.codigo);
  return leido.valor;
};
const resumen = (d: { vendidas: number; sinLlegada: number; ingreso: { aTexto(): string } }) => [
  d.vendidas,
  d.sinLlegada,
  d.ingreso.aTexto(),
];
/** Sin disparadores, como superusuario: revisar cada noche no es lo que aquí se mide. */
const SEMBRAR_ANIO = `
  WITH sin_disparadores AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS rol),
  nuevas AS MATERIALIZED (
    SELECT h.empresa_id, h.sede_id, h.tipo_id, h.id AS habitacion_id, gen_random_uuid() AS id,
           $2::date + 2 * n AS entrada, (row_number() OVER ())::int + 5000 AS numero
      FROM habitaciones h, generate_series(0, 184) n, sin_disparadores WHERE h.empresa_id = $1 AND rol = 'replica'),
  p AS (
    INSERT INTO politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida, recibe_ninos, recibe_mascotas)
    SELECT DISTINCT empresa_id, sede_id, 1, time '15:00', time '12:00', true, false FROM nuevas ON CONFLICT DO NOTHING),
  r AS (
    INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
    SELECT empresa_id, sede_id, id, numero, tipo_id, 1, 1 FROM nuevas),
  e AS (
    INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
    SELECT empresa_id, sede_id, id, habitacion_id, entrada, entrada + 2, id FROM nuevas)
  INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
  SELECT empresa_id, sede_id, id, entrada + d, 100000 FROM nuevas, generate_series(0, 1) d`;
/** Cancelada con ese cobro, como la deja la API: la estadía se suelta y las noches se quedan. */
async function soltar(reservaId: string, penalidad: number, motivo = 'huesped') {
  await s.admin.pool.query(
    `INSERT INTO cancelaciones (empresa_id, sede_id, reserva_id, motivo, penalidad)
     SELECT empresa_id, sede_id, reserva_id, $2, $3 FROM estadias WHERE reserva_id = $1`,
    [reservaId, motivo, penalidad],
  );
  await s.admin.pool.query('UPDATE estadias SET liberada_por = reserva_id WHERE reserva_id = $1', [
    reservaId,
  ]);
}
const activas = async (en = hotel.centro) =>
  (
    await filas<{ n: number }>(
      "SELECT count(*)::int AS n FROM habitaciones WHERE sede_id = $1 AND estado = 'activa'",
      [en.acceso.sedeActivaId],
    )
  )[0]!.n;

let ids: readonly string[];
beforeAll(async () => {
  ({ ids } = await tipoCon(6));
});

describe('qué cuenta', () => {
  it('noches vigentes por día; la cancelada y la que no llegó quedan aparte, con su cobro acotado', async () => {
    await vendidaAntes(ids[0]!, noche(-20), noche(-18));
    await vendidaAntes(ids[1]!, noche(-20), noche(-19));
    await soltar(await vendidaAntes(ids[2]!, noche(-20), noche(-18)), 40_000, 'no-show');
    // Anotada por fuera con más del 20 %: el informe la acota igual que la cuenta.
    await soltar(await vendidaAntes(ids[3]!, noche(-19), noche(-18)), 90_000);
    // Entraba antes del periodo: su cobro es de otro informe.
    await soltar(await vendidaAntes(ids[4]!, noche(-22), noche(-18)), 10_000);

    const { dias, cumplido, cobrosPorCancelar } = await informe(noche(-20), noche(-19));
    expect(dias.map(resumen)).toEqual([
      [2, 2, '200000.00'],
      [1, 1, '100000.00'],
    ]);
    expect(cumplido.adr?.aTexto()).toBe('100000.00');
    expect(cobrosPorCancelar.aTexto()).toBe('60000.00');
  });

  it('quien se fue antes solo cuenta lo que durmió, y con check-in no está entre las que faltan', async () => {
    // Por día y no por «cumplido»: de madrugada, la noche de ayer todavía está corriendo.
    const vendidas = async () =>
      (await informe(dia(-1), dia(2))).dias.map((d) => d.vendidas - d.sinLlegada);
    const antes = await vendidas();
    const { id } = await alojado(-1, 3);
    const mas = (n: readonly number[]) => antes.map((v, i) => v + (n[i] ?? 0));
    const con = await informe(dia(-1), dia(2));
    expect(con.dias.map((d) => d.vendidas - d.sinLlegada)).toEqual(mas([1, 1, 1, 1]));
    expect(con.cumplido.vendidas + con.porVenir.vendidas).toBe(
      con.dias.reduce((suma, d) => suma + d.vendidas, 0),
    );
    expect(await irse(id, 1)).toBe('ok');
    expect(await vendidas()).toEqual(mas([1, 0, 0, 0]));
  });
});

describe('cuántas habitaciones había', () => {
  it('las del cierre si se cerró; si no, las de hoy; y nada antes del primer dato', async () => {
    await s.admin.pool.query(
      'INSERT INTO cierres_dia (empresa_id, sede_id, fecha, habitaciones) VALUES ($1, $2, $3, 40)',
      [hotel.empresaId, hotel.centro.acceso.sedeActivaId, noche(-19)],
    );
    const vista = await informe(noche(-23), noche(-17));
    const hoy = await activas();
    expect(vista.primerCierre).toBe(noche(-19));
    // La primera vendida que sigue en pie es de hace 20 noches: la cancelada de antes no abre el informe.
    expect(vista.dias.map((d) => [d.estado, d.habitaciones])).toEqual([
      ...[-23, -22, -21].map(() => ['sin-datos', 0]),
      ['sin-cerrar', hoy],
      ['cerrado', 40],
      ...[-18, -17].map(() => ['sin-cerrar', hoy]),
    ]);
    expect(vista.sinCerrar).toBe(3);
  });

  it('la inactiva no cuenta y la que está fuera de servicio sí', async () => {
    const antes = await activas();
    const { ids: nuevas } = await tipoCon(2);
    await s.admin.pool.query("UPDATE habitaciones SET estado = 'inactiva' WHERE id = $1", [
      nuevas[0],
    ]);
    await s.admin.pool.query(
      `INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado)
       SELECT empresa_id, sede_id, id, 'fuera-de-servicio' FROM habitaciones WHERE id = $1
       ON CONFLICT (empresa_id, sede_id, habitacion_id) DO UPDATE SET estado = 'fuera-de-servicio'`,
      [nuevas[1]],
    );
    expect((await informe(noche(5), noche(5))).porVenir.habitaciones).toBe(antes + 1);
  });
});

it('otra sede y otro hotel no ven nada de esta', async () => {
  const otro = await hotelNuevo();
  for (const quien of [hotel.playa, otro.centro]) {
    const { cumplido, primerCierre, cobrosPorCancelar } = await informe(
      noche(-23),
      noche(-1),
      quien,
    );
    expect(cumplido).toMatchObject({ vendidas: 0, habitaciones: 0, ocupacion: null });
    expect([primerCierre, cobrosPorCancelar.aTexto()]).toEqual([null, '0.00']);
  }
});

it('un año de un hotel lleno, en menos de un segundo', async () => {
  const grande = await hotelNuevo();
  await tipoCon(40, grande.centro);
  const desde = noche(-380);
  // De a dos noches seguidas, 40 habitaciones por 370 días.
  const { rowCount } = await s.admin.pool.query(SEMBRAR_ANIO, [grande.empresaId, desde]);
  expect(rowCount).toBe(40 * 370);
  await s.admin.pool.query('ANALYZE noches_reserva, estadias');
  const inicio = performance.now();
  const { cumplido } = await informe(sumarDias(desde, 4), sumarDias(desde, 368), grande.centro);
  expect(performance.now() - inicio).toBeLessThan(1_000);
  expect(cumplido).toMatchObject({ vendidas: 365 * 40, ocupacion: '100.0' });
});
