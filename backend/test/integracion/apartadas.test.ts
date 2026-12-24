import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { PedidoDeApartar } from '../../src/modulos/reservas/aplicacion/apartar-habitaciones';
import { codigo, habitaciones, s, tipos } from './apoyo-habitaciones';
import {
  apartador,
  cambiarApartadas,
  consultarGrupos,
  crear,
  dia,
  ejecutor,
  hotel,
  insertar,
  libres,
  pedido as pedidoSuelto,
  tipoCon,
} from './apoyo-reservas';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { sql } from 'drizzle-orm';

const apartar = apartador();
const otro = apartador();

const pedido = (
  tipoId: string,
  cuantas: number,
  cambios: Partial<PedidoDeApartar> = {},
): PedidoDeApartar => ({
  ...{
    bloqueoId: randomUUID(),
    grupoId: randomUUID(),
    responsable: { responsableId: null, companiaId: null },
  },
  ...{ entrada: dia(10), salida: dia(12), hasta: dia(5) },
  habitaciones: [{ tipoId, cuantas }],
  ...cambios,
});
/** Como si hubieran pasado los días: la base usa el reloj de verdad. */
const vencer = (bloqueoId: string) =>
  s.admin.pool.query('UPDATE bloqueos SET hasta = $2 WHERE id = $1', [bloqueoId, dia(-1)]);

describe('habitaciones apartadas en PostgreSQL (#93)', () => {
  it('no se ofrecen ni se venden; al liberarlas o vencer vuelven a la venta', async () => {
    const { tipoId, ids } = await tipoCon(3);
    const p = pedido(tipoId, 2);
    expect(codigo(await apartar.ejecutar(hotel.centro, p))).toBe('ok');
    expect(await libres(tipoId)).toBe(1);
    expect(await libres(tipoId, 12, 14)).toBe(3);
    const elegida = { ...pedidoSuelto(tipoId), habitacionId: ids[0]! };
    expect(codigo(await crear.ejecutar(hotel.centro, elegida))).toBe('reserva.habitacion_ocupada');
    expect(codigo(await cambiarApartadas.liberar(hotel.centro, p.bloqueoId))).toBe('ok');
    expect(await libres(tipoId)).toBe(3);
    const q = pedido(tipoId, 3);
    expect(codigo(await apartar.ejecutar(hotel.centro, q))).toBe('ok');
    await vencer(q.bloqueoId);
    expect(await libres(tipoId)).toBe(3);
    expect(codigo(await crear.ejecutar(hotel.centro, elegida))).toBe('ok');
  });

  it('aparecen en su grupo y en la lista, aunque no tenga reservas; en otra sede no existen', async () => {
    const { tipoId } = await tipoCon(2);
    const p = pedido(tipoId, 2);
    await apartar.ejecutar(hotel.centro, p);
    const { grupos } = await consultarGrupos.vigentes(hotel.centro);
    expect(grupos.find((g) => g.grupoId === p.grupoId)).toMatchObject({
      ...{ habitaciones: 0, apartadas: 2, entrada: dia(10), salida: dia(12) },
    });
    expect(await consultarGrupos.uno(hotel.centro, p.grupoId, true)).toMatchObject({
      valor: { reservas: [], apartadas: [{ hasta: dia(5), habitaciones: [{ cuantas: 2 }] }] },
    });
    expect(codigo(await cambiarApartadas.liberar(hotel.playa, p.bloqueoId))).toBe(
      'bloqueo.no_encontrado',
    );
  });

  it('apartar y vender a la vez las últimas, desde dos procesos: gana uno solo', async () => {
    for (let vez = 0; vez < 5; vez += 1) {
      const { tipoId } = await tipoCon(1);
      const codigos = await Promise.all([
        apartar.ejecutar(hotel.centro, pedido(tipoId, 1)),
        otro.ejecutar(hotel.centro, pedido(tipoId, 1)),
        crear.ejecutar(hotel.centro, pedidoSuelto(tipoId)),
      ]);
      expect(codigos.map(codigo).filter((c) => c === 'ok')).toHaveLength(1);
      expect(await libres(tipoId)).toBe(0);
    }
  });

  it('el mismo envío dos veces a la vez aparta una vez', async () => {
    const { tipoId } = await tipoCon(4);
    const p = pedido(tipoId, 2);
    const r = await Promise.all([
      apartar.ejecutar(hotel.centro, p),
      otro.ejecutar(hotel.centro, p),
    ]);
    expect(r.map(codigo)).toEqual(['ok', 'ok']);
    expect(await libres(tipoId)).toBe(2);
  });

  it('una habitación apartada no se desactiva hasta liberarla', async () => {
    const { tipoId, ids } = await tipoCon(1);
    const p = pedido(tipoId, 1);
    await apartar.ejecutar(hotel.centro, p);
    expect(codigo(await habitaciones.cambiarEstado(hotel.centro, ids[0]!, 'inactiva'))).toBe(
      'habitacion.con_reservas',
    );
    await cambiarApartadas.liberar(hotel.centro, p.bloqueoId);
    expect(codigo(await habitaciones.cambiarEstado(hotel.centro, ids[0]!, 'inactiva'))).toBe('ok');
  });

  it('el tipo que se apartó no se elimina, y el motivo no manda a buscar habitaciones', async () => {
    const [{ tipoId, ids }, otroTipo] = [await tipoCon(1), await tipoCon(1)];
    const p = pedido(tipoId, 1);
    await apartar.ejecutar(hotel.centro, p);
    await cambiarApartadas.liberar(hotel.centro, p.bloqueoId);
    await s.admin.pool.query('UPDATE habitaciones SET tipo_id = $2 WHERE id = $1', [
      ids[0],
      otroTipo.tipoId,
    ]);
    expect(codigo(await tipos.eliminar(hotel.centro, tipoId))).toBe('tipo_habitacion.con_reservas');
  });

  it('se alarga la fecha contra la base de verdad', async () => {
    const { tipoId } = await tipoCon(1);
    const p = pedido(tipoId, 1);
    await apartar.ejecutar(hotel.centro, p);
    const cambio = { hasta: dia(8), hastaVista: dia(5) };
    expect(codigo(await cambiarApartadas.cambiarPlazo(hotel.centro, p.bloqueoId, cambio))).toBe(
      'ok',
    );
    expect(await consultarGrupos.uno(hotel.centro, p.grupoId, true)).toMatchObject({
      valor: { apartadas: [{ hasta: dia(8) }] },
    });
  });

  it('una reserva no se pasa a una habitación apartada', async () => {
    const { tipoId, ids } = await tipoCon(2);
    await apartar.ejecutar(hotel.centro, pedido(tipoId, 1));
    const suya = pedidoSuelto(tipoId);
    await crear.ejecutar(hotel.centro, suya);
    await expect(
      s.admin.pool.query(
        'UPDATE estadias SET habitacion_id = $2 WHERE habitacion_id = $1',
        ids.toReversed(),
      ),
    ).rejects.toMatchObject({ constraint: 'estadias_sin_cruces' });
  });
});

describe('lo que la base impide aunque la aplicación se equivoque', () => {
  const cruce = { code: '23P01', constraint: 'estadias_sin_cruces' };

  it('ni vender lo apartado, ni apartar lo vendido o lo apartado', async () => {
    const { tipoId, ids } = await tipoCon(2);
    const p = pedido(tipoId, 1);
    await apartar.ejecutar(hotel.centro, p);
    await expect(insertar(ids[0]!, dia(11), dia(13))).rejects.toMatchObject(cruce);
    await insertar(ids[0]!, dia(12), dia(13));
    await insertar(ids[1]!, dia(10), dia(12));
    const meter = (habitacion: string) =>
      s.admin.pool.query(
        `WITH b AS (
           INSERT INTO bloqueos (empresa_id, sede_id, id, grupo_id, entrada, salida, hasta)
           SELECT empresa_id, sede_id, gen_random_uuid(), grupo_id, entrada, salida, hasta
             FROM bloqueos WHERE id = $1 RETURNING *)
         INSERT INTO habitaciones_apartadas (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id)
         SELECT empresa_id, sede_id, id, $2, $3 FROM b`,
        [p.bloqueoId, habitacion, tipoId],
      );
    await expect(meter(ids[0]!)).rejects.toMatchObject({ code: expect.any(String) as string });
    await expect(meter(ids[1]!)).rejects.toMatchObject({ code: expect.any(String) as string });
  });

  it('lo que venció o se liberó no revive', async () => {
    const { tipoId } = await tipoCon(2);
    const [vencido, soltado] = [pedido(tipoId, 1), pedido(tipoId, 1)];
    await apartar.ejecutar(hotel.centro, vencido);
    await apartar.ejecutar(hotel.centro, soltado);
    await vencer(vencido.bloqueoId);
    await cambiarApartadas.liberar(hotel.centro, soltado.bloqueoId);
    const tocadas = await ejecutor.ejecutar(contextoDe(hotel.centro), async (tx) => {
      const { rowCount } = await tx.execute(sql`
        UPDATE bloqueos SET hasta = ${dia(6)}, soltado = false
         WHERE id IN (${vencido.bloqueoId}, ${soltado.bloqueoId})`);
      return rowCount;
    });
    expect(tocadas).toBe(0);
  });
});
