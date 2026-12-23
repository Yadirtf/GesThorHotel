import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { reservas } from '../../src/modulos/reservas/infraestructura/leer-reservas-pg';
import { pedido as huespedNuevo } from '../unitarias/huespedes/huespedes-en-memoria';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import { casos, documento, hotelConContacto } from './apoyo-huespedes';
import {
  cotizacion,
  crear,
  dia,
  ejecutor,
  hotel,
  insertar,
  otraInstancia,
  pedido,
  tipoCon,
  ultimas,
} from './apoyo-reservas';

/** Reservas sobre la base real (#80): todo o nada, lo que queda guardado y el huésped. */
const filas = async <T extends object>(consulta: string, valores: unknown[]): Promise<T[]> =>
  (await s.admin.pool.query<T>(consulta, valores)).rows;
const guardado = async (reservaId: string) => ({
  reserva: (await filas('SELECT * FROM reservas WHERE id = $1', [reservaId]))[0],
  estadia: (
    await filas('SELECT entrada::text, salida::text FROM estadias WHERE reserva_id = $1', [
      reservaId,
    ])
  )[0],
  noches: await filas<{ fecha: string; precio: string }>(
    'SELECT fecha::text, precio FROM noches_reserva WHERE reserva_id = $1 ORDER BY fecha',
    [reservaId],
  ),
  eventos: await filas<{ carga: Record<string, unknown> }>(
    `SELECT carga FROM plataforma.outbox WHERE tipo = 'reservas.reserva-creada' AND carga ->> 'reservaId' = $1`,
    [reservaId],
  ),
});

describe('lo que queda guardado', () => {
  it('reserva, noches, política y evento; cambiar la tarifa después no los toca', async () => {
    const { tipoId } = await tipoCon(1);
    const p = pedido(tipoId, 10, 13);
    const r = await crear.ejecutar(hotel.centro, p);
    expect(codigo(r)).toBe('ok');
    const antes = await guardado(p.reservaId);
    expect(antes.reserva).toMatchObject({ personas: 2, politica: 1, huesped_id: null });
    expect(antes.estadia).toEqual({ entrada: dia(10), salida: dia(13) });
    expect(antes.noches).toEqual([10, 11, 12].map((n) => ({ fecha: dia(n), precio: '120000.00' })));
    expect(antes.eventos).toHaveLength(1);
    expect(antes.eventos[0]?.carga).toMatchObject({ total: '360000.00', politica: 1 });
    await s.admin.pool.query('UPDATE tarifas_base SET precio = 500000 WHERE tipo_id = $1', [
      tipoId,
    ]);
    expect(await crear.ejecutar(hotel.centro, p)).toEqual(r);
    expect(await guardado(p.reservaId)).toEqual(antes);
  });

  it('si falla cualquier escritura no queda nada', async () => {
    const { tipoId } = await tipoCon(1);
    for (const tabla of ['reservas', 'estadias', 'noches_reserva', 'plataforma.outbox']) {
      const p = pedido(tipoId);
      await s.admin.pool.query(
        `CREATE OR REPLACE FUNCTION public.romper_prueba() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN IF current_setting('app.empresa_id', true) = '${hotel.empresaId}' THEN RAISE 'rota'; END IF; RETURN NEW; END $$`,
      );
      await s.admin.pool.query(
        `CREATE TRIGGER romper_prueba BEFORE INSERT ON ${tabla} FOR EACH ROW EXECUTE FUNCTION public.romper_prueba()`,
      );
      try {
        await expect(crear.ejecutar(hotel.centro, p), tabla).rejects.toThrow();
      } finally {
        await s.admin.pool.query('DROP FUNCTION public.romper_prueba() CASCADE');
      }
      expect(await guardado(p.reservaId), tabla).toEqual({
        reserva: undefined,
        estadia: undefined,
        noches: [],
        eventos: [],
      });
    }
    expect(codigo(await crear.ejecutar(hotel.centro, pedido(tipoId)))).toBe('ok');
  });

  it('quince a la vez en dos instancias: números seguidos desde 1001 y una sola política', async () => {
    const otro = await hotelNuevo();
    const { tipoId } = await tipoCon(15, otro.centro);
    const r = await Promise.all(
      Array.from({ length: 15 }, (_, i) =>
        (i % 2 ? crear : otraInstancia).ejecutar(otro.centro, pedido(tipoId)),
      ),
    );
    const numeros = r.flatMap((x) => (x.ok ? [x.valor.numero] : []));
    expect(numeros.sort()).toEqual(Array.from({ length: 15 }, (_, i) => 1001 + i));
    expect(
      await filas('SELECT numero FROM politicas_sede WHERE empresa_id = $1', [otro.empresaId]),
    ).toEqual([{ numero: 1 }]);
  });

  it('el id de otra sede no se puede repetir ni revela la reserva', async () => {
    const aqui = await tipoCon(1);
    const alla = await tipoCon(1, hotel.playa);
    const p = pedido(aqui.tipoId);
    expect(codigo(await crear.ejecutar(hotel.centro, p))).toBe('ok');
    const r = await crear.ejecutar(hotel.playa, { ...p, tipoId: alla.tipoId });
    expect(codigo(r)).toBe('reserva.id_en_uso');
  });
});

describe('huésped de la reserva', () => {
  it('se guarda el de la empresa; con la autorización retirada o de otra empresa, no', async () => {
    const [propio, ajeno] = [await hotelConContacto(), await hotelConContacto()];
    const registrar = async (quien: Solicitante) => {
      const r = await casos().registrar.ejecutar(
        quien,
        huespedNuevo({ nombres: 'Luz Marina', documento: documento() }),
      );
      if (!r.ok) throw new Error(r.error.codigo);
      return r.valor.huespedId;
    };
    const { tipoId } = await tipoCon(3, propio.centro);
    const mio = await registrar(propio.centro);
    const reservar = (huespedId: string) =>
      crear.ejecutar(propio.centro, { ...pedido(tipoId), huespedId });
    const r = await reservar(mio);
    expect(r.ok && r.valor.huesped).toBe('Luz Marina Pérez');
    expect(codigo(await reservar(await registrar(ajeno.centro)))).toBe(
      'reserva.huesped_no_disponible',
    );
    const retiro = await casos().autorizacion.ejecutar(propio.centro, mio, {
      decision: 'revocada',
      canal: 'presencial',
    });
    expect(codigo(retiro)).toBe('ok');
    expect(codigo(await reservar(mio))).toBe('reserva.huesped_no_disponible');
    // La que ya tenía la conserva: el hotel la necesita para cumplirla.
    const lista = await ultimas.ejecutar(propio.centro, null);
    expect(lista.reservas.map((x) => x.huesped)).toEqual(['Luz Marina Pérez']);
  });
});

describe('leer', () => {
  it('la lista usa el índice del número y las otras fechas salen de lo ocupado', async () => {
    const plan = await ejecutor.ejecutar(contextoDe(hotel.centro), async (tx) => {
      await tx.execute(sql`SET LOCAL enable_seqscan = off`);
      // Con una tabla casi vacía, ordenar cuesta lo mismo que el índice y el plan varía entre corridas.
      await tx.execute(sql`SET LOCAL enable_sort = off`);
      const { rows } = await tx.execute(
        sql`EXPLAIN ${reservas(sql`ORDER BY numero DESC LIMIT 21`)}`,
      );
      return JSON.stringify(rows);
    });
    // Las reservas salen ya en orden y solo las de la página: ordenar esas pocas al final no cuesta.
    expect(plan).toMatch(
      /CTE r[^>]*->\s+Limit[^>]*->\s+Index Scan Backward using reservas_numero_unico/,
    );
    const { playa } = await hotelNuevo();
    const { ids } = await tipoCon(1, playa);
    await insertar(ids[0]!, dia(10), dia(12), playa.empresaId);
    expect((await cotizacion(10, 12, playa)).otrasFechas).toEqual([
      { entrada: dia(8), salida: dia(10) },
      { entrada: dia(12), salida: dia(14) },
    ]);
  });
});
