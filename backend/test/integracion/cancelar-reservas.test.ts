import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Motivo } from '../../src/modulos/reservas/dominio/cancelacion';
import { codigo, habitaciones, hotelNuevo, s } from './apoyo-habitaciones';
import {
  cancelar,
  cancelarEn,
  crear,
  dia,
  ejecutor,
  hotel,
  libres,
  otraInstancia,
  pedido,
  tipoCon,
  ultimas,
} from './apoyo-reservas';

/** Cancelar sobre la base real (#95): soltar noches, todo o nada, carreras y lo que la base no deja hacer. */
const pedir = (reservaId: string, motivo: Motivo = 'huesped', penalidadVista = '0.00') => ({
  reservaId,
  motivo,
  penalidadVista,
});
async function vender(tipoId: string, desde = 10, hasta = 12, en: Solicitante = hotel.centro) {
  const p = pedido(tipoId, desde, hasta);
  expect(codigo(await crear.ejecutar(en, p))).toBe('ok');
  return p;
}
const cuenta = async (reservaId: string) => {
  const { rows } = await s.admin.pool.query<Record<string, number>>(
    `SELECT (SELECT count(*)::int FROM cancelaciones WHERE reserva_id = $1) AS cancelaciones,
            (SELECT count(*)::int FROM estadias WHERE reserva_id = $1 AND liberada_por = $1) AS sueltas,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE carga ->> 'reservaId' = $1::text AND tipo <> 'reservas.reserva-creada') AS eventos`,
    [reservaId],
  );
  return rows[0];
};
const HECHA = { cancelaciones: 1, sueltas: 1, eventos: 1 };
const NADA = { cancelaciones: 0, sueltas: 0, eventos: 0 };
const politica = (dias: number, en = hotel) =>
  s.admin.pool.query(
    `INSERT INTO politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida, dias_cancelacion_gratis, recibe_ninos, recibe_mascotas)
     SELECT $1, $2, coalesce(max(numero), 0) + 1, '15:00', '12:00', $3, true, false FROM politicas_sede WHERE sede_id = $2`,
    [en.empresaId, en.centro.acceso.sedeActivaId, dias],
  );

describe('cancelar suelta la habitación', () => {
  it('la última se vuelve a vender en las mismas noches, y la cancelada sigue en la lista', async () => {
    const { tipoId } = await tipoCon(1);
    const p = await vender(tipoId);
    expect(await libres(tipoId)).toBe(0);
    expect(codigo(await cancelar.ejecutar(hotel.centro, pedir(p.reservaId)))).toBe('ok');
    expect(await cuenta(p.reservaId)).toEqual(HECHA);
    expect(await libres(tipoId)).toBe(1);
    await vender(tipoId);
    expect(await libres(tipoId)).toBe(0);
    const { reservas } = await ultimas.ejecutar(hotel.centro, null);
    const vista = reservas.find((r) => r.reservaId === p.reservaId);
    expect(vista?.cancelacion?.motivo).toBe('huesped');
    // Repetir la venta de una cancelada no la revive.
    const otra = await crear.ejecutar(hotel.centro, p);
    expect(otra.ok && otra.valor.cancelacion).toBeTruthy();
  });

  it('la habitación ya se puede desactivar', async () => {
    const { tipoId, ids } = await tipoCon(1);
    const p = await vender(tipoId);
    const desactivar = () => habitaciones.cambiarEstado(hotel.centro, ids[0]!, 'inactiva');
    expect(codigo(await desactivar())).not.toBe('ok');
    await cancelar.ejecutar(hotel.centro, pedir(p.reservaId));
    expect(codigo(await desactivar())).toBe('ok');
  });

  it('se cobra según la política con que se vendió, no la de hoy', async () => {
    const h = await hotelNuevo();
    const { tipoId } = await tipoCon(3, h.centro);
    const gratis = await vender(tipoId, 2, 4, h.centro);
    await politica(7, h);
    const cobrada = await vender(tipoId, 2, 4, h.centro);
    await politica(0, h);
    expect(codigo(await cancelar.ejecutar(h.centro, pedir(gratis.reservaId)))).toBe('ok');
    const vieja = pedir(cobrada.reservaId);
    expect(codigo(await cancelar.ejecutar(h.centro, vieja))).toBe('reserva.penalidad_cambio');
    expect(await cuenta(cobrada.reservaId)).toEqual(NADA);
    const r = await cancelar.ejecutar(h.centro, { ...vieja, penalidadVista: '48000.00' });
    expect(r.ok && r.valor.cancelacion?.penalidad.aTexto()).toBe('48000.00');
  });

  it('no llegó: suelta todas las noches', async () => {
    const { tipoId } = await tipoCon(1);
    const p = await vender(tipoId, 0, 5);
    const manana = cancelarEn(new Date(Date.now() + 86_400_000));
    expect(codigo(await manana.ejecutar(hotel.centro, pedir(p.reservaId, 'no-show')))).toBe('ok');
    expect(await libres(tipoId, 1, 5)).toBe(1);
  });
});

describe('todo o nada y a la vez', () => {
  it('si falla cualquier escritura, sigue en pie', async () => {
    const { tipoId } = await tipoCon(1);
    const p = await vender(tipoId);
    for (const [cuando, tabla] of [
      ['INSERT', 'cancelaciones'],
      ['UPDATE', 'estadias'],
      ['INSERT', 'plataforma.outbox'],
    ] as const) {
      await s.admin.pool.query(
        `CREATE OR REPLACE FUNCTION public.romper_cancelar() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN IF current_setting('app.empresa_id', true) = '${hotel.empresaId}' THEN RAISE 'rota'; END IF; RETURN NEW; END $$`,
      );
      await s.admin.pool.query(
        `CREATE TRIGGER romper_cancelar BEFORE ${cuando} ON ${tabla} FOR EACH ROW EXECUTE FUNCTION public.romper_cancelar()`,
      );
      try {
        await expect(cancelar.ejecutar(hotel.centro, pedir(p.reservaId)), tabla).rejects.toThrow();
      } finally {
        await s.admin.pool.query('DROP FUNCTION public.romper_cancelar() CASCADE');
      }
      expect(await cuenta(p.reservaId), tabla).toEqual(NADA);
    }
  });

  it('diez cancelaciones a la vez con dos motivos: queda una sola', async () => {
    const { tipoId } = await tipoCon(1);
    const p = await vender(tipoId);
    const otra = cancelarEn(new Date());
    const r = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        (i % 2 ? otra : cancelar).ejecutar(
          hotel.centro,
          pedir(p.reservaId, i % 3 ? 'huesped' : 'hotel'),
        ),
      ),
    );
    expect(await cuenta(p.reservaId)).toEqual(HECHA);
    const motivos = new Set(r.flatMap((x) => (x.ok ? x.valor.cancelacion?.motivo : [])));
    expect(motivos.size).toBe(1);
    expect(new Set(r.map(codigo))).toEqual(new Set(['ok', 'reserva.ya_cancelada']));
  });

  it('cancelar y vender a la vez nunca vende dos veces la misma noche', async () => {
    const { tipoId } = await tipoCon(1);
    for (let i = 0; i < 5; i += 1) {
      const p = await vender(tipoId);
      const [, ...ventas] = await Promise.all([
        cancelar.ejecutar(hotel.centro, pedir(p.reservaId)),
        crear.ejecutar(hotel.centro, pedido(tipoId)),
        otraInstancia.ejecutar(hotel.centro, pedido(tipoId)),
      ]);
      const vendidas = ventas.flatMap((v) => (v.ok ? [v.valor.reservaId] : []));
      expect(vendidas.length).toBeLessThanOrEqual(1);
      for (const id of vendidas) await cancelar.ejecutar(hotel.centro, pedir(id));
      expect(await libres(tipoId)).toBe(1);
    }
  });
});

describe('lo que la base no deja hacer', () => {
  const comoApp = (consulta: ReturnType<typeof sql>, quien = hotel.centro) =>
    ejecutor.ejecutar(contextoDe(quien), async (tx) => (await tx.execute(consulta)).rowCount);
  const causa = (p: Promise<unknown>) =>
    p.then(
      () => 'ok',
      (e: unknown) => String((e as { cause?: Error }).cause?.message ?? e),
    );

  it('soltar sin cancelación, volver a ocupar, mover fechas ni editar lo cobrado', async () => {
    const { tipoId } = await tipoCon(2);
    const [p, q] = [await vender(tipoId), await vender(tipoId)];
    const soltar = (de: string, por: string) =>
      comoApp(sql`UPDATE estadias SET liberada_por = ${por} WHERE reserva_id = ${de}`);
    expect(await causa(soltar(p.reservaId, p.reservaId))).toMatch(/estadias_liberada/);
    await cancelar.ejecutar(hotel.centro, pedir(p.reservaId));
    expect(await causa(soltar(q.reservaId, p.reservaId))).toMatch(/liberada_por_la_suya/);
    expect(
      await comoApp(sql`UPDATE estadias SET liberada_por = NULL WHERE reserva_id = ${p.reservaId}`),
    ).toBe(0);
    for (const prohibida of [
      sql`UPDATE estadias SET reserva_id = ${p.reservaId} WHERE reserva_id = ${q.reservaId}`,
      sql`UPDATE noches_reserva SET precio = 1`,
      sql`UPDATE cancelaciones SET penalidad = 0`,
      sql`DELETE FROM cancelaciones`,
      sql`DELETE FROM estadias`,
    ]) {
      expect(await causa(comoApp(prohibida))).toMatch(/permission denied/);
    }
  });

  it('otra empresa ni la ve ni la cancela, y no sabe que existe', async () => {
    const otro = await hotelNuevo();
    const { tipoId } = await tipoCon(1);
    const p = await vender(tipoId);
    const ajeno = await cancelar.ejecutar(otro.centro, pedir(p.reservaId));
    expect(codigo(ajeno)).toBe('reserva.no_encontrada');
    expect(codigo(await cancelar.consultar(otro.centro, p.reservaId))).toBe(
      'reserva.no_encontrada',
    );
    expect(await cuenta(p.reservaId)).toEqual(NADA);
    expect(p.entrada).toBe(dia(10));
  });
});
