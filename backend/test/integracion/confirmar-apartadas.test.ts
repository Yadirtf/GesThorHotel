import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { codigo, habitaciones, s } from './apoyo-habitaciones';
import {
  apartador,
  cambiarApartadas,
  cancelar,
  consultarGrupos,
  dia,
  ejecutor,
  hotel,
  insertar,
  libres,
  tipoCon,
  vendedorDeGrupos,
} from './apoyo-reservas';

/** Lo apartado que pasa a reserva, contra la base de verdad (#93, ADR-0027). */
const apartar = apartador();
const [vender, otro] = [vendedorDeGrupos(), vendedorDeGrupos()];
const NOCHES = { entrada: dia(10), salida: dia(12) };

async function apartadas(cuantas: number, noches = NOCHES, hasta = dia(5)) {
  const { tipoId, ids } = await tipoCon(cuantas);
  const [bloqueoId, grupoId] = [randomUUID(), randomUUID()];
  const r = await apartar.ejecutar(hotel.centro, {
    ...{
      bloqueoId,
      grupoId,
      responsable: { responsableId: null, companiaId: null },
      ...noches,
      hasta,
    },
    habitaciones: [{ tipoId, cuantas }],
  });
  expect(codigo(r)).toBe('ok');
  const pedido = (n: number) => ({
    ...{ grupoId, bloqueoId, planId: null, ...noches },
    habitaciones: Array.from({ length: n }, () => ({
      reservaId: randomUUID(),
      tipoId,
      personas: 2,
    })),
    totalVisto: `${240_000 * n}.00`,
  });
  return { tipoId, ids, bloqueoId, grupoId, pedido };
}
const ver = async (grupoId: string) => {
  const r = await consultarGrupos.uno(hotel.centro, grupoId, false);
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};

describe('confirmar lo apartado en PostgreSQL', () => {
  it('se vende la misma habitación, y lo que falta sigue apartado', async () => {
    const { tipoId, grupoId, bloqueoId, pedido } = await apartadas(3);
    const dos = pedido(2);
    expect(codigo(await vender.agregar(hotel.centro, dos))).toBe('ok');
    expect(codigo(await otro.agregar(hotel.centro, dos))).toBe('ok');
    expect(await ver(grupoId)).toMatchObject({
      ...{ reservas: [{}, {}], apartadas: [{ habitaciones: [{ tipoId, cuantas: 1 }] }] },
    });
    const { grupos } = await consultarGrupos.vigentes(hotel.centro);
    expect(grupos.find((g) => g.grupoId === grupoId)).toMatchObject({
      ...{ habitaciones: 2, apartadas: 1 },
    });
    expect(await libres(tipoId)).toBe(0);
    await cambiarApartadas.liberar(hotel.centro, bloqueoId);
    expect(await libres(tipoId)).toBe(1);
  });

  it('confirmadas todas no queda nada apartado, y cancelar una la devuelve a la venta', async () => {
    const { tipoId, ids, grupoId, pedido } = await apartadas(1);
    expect(codigo(await vender.agregar(hotel.centro, pedido(1)))).toBe('ok');
    const { reservas, apartadas: quedan } = await ver(grupoId);
    expect(quedan).toEqual([]);
    expect(await libres(tipoId)).toBe(0);
    const [reserva] = reservas;
    const cancelada = await cancelar.ejecutar(hotel.centro, {
      ...{ reservaId: reserva!.reservaId, motivo: 'huesped', penalidadVista: '0.00' },
    });
    expect(codigo(cancelada)).toBe('ok');
    expect(await libres(tipoId)).toBe(1);
    await insertar(ids[0]!, dia(10), dia(12));
  });

  it('dos personas confirmando a la vez: ninguna habitación queda dos veces', async () => {
    for (let vez = 0; vez < 5; vez += 1) {
      const { grupoId, pedido } = await apartadas(2);
      const codigos = await Promise.all([
        vender.agregar(hotel.centro, pedido(2)).then(codigo),
        otro.agregar(hotel.centro, pedido(1)).then(codigo),
      ]);
      expect(codigos.filter((c) => c === 'ok')).toHaveLength(1);
      const { reservas, apartadas: quedan } = await ver(grupoId);
      const pendientes = quedan.flatMap((b) => b.habitaciones).reduce((t, h) => t + h.cuantas, 0);
      expect(reservas.length + pendientes).toBe(2);
    }
  });

  it('confirmar y liberar a la vez: o se venden, o vuelven a la venta', async () => {
    for (let vez = 0; vez < 5; vez += 1) {
      const { tipoId, grupoId, bloqueoId, pedido } = await apartadas(2);
      const [venta] = await Promise.all([
        vender.agregar(hotel.centro, pedido(2)).then(codigo),
        cambiarApartadas.liberar(hotel.centro, bloqueoId),
      ]);
      expect(['ok', 'bloqueo.ya_liberado']).toContain(venta);
      expect((await ver(grupoId)).reservas).toHaveLength(venta === 'ok' ? 2 : 0);
      expect(await libres(tipoId)).toBe(venta === 'ok' ? 0 : 2);
    }
  });

  it('apartada conserva su tipo; confirmada ya se le puede cambiar', async () => {
    const { ids, pedido } = await apartadas(1);
    const { tipoId } = await tipoCon(1);
    const cambiar = () => habitaciones.editar(hotel.centro, ids[0]!, { tipoId }).then(codigo);
    expect(await cambiar()).toBe('habitacion.apartada');
    expect(codigo(await vender.agregar(hotel.centro, pedido(1)))).toBe('ok');
    expect(await cambiar()).toBe('ok');
  });

  it('confirmada cuenta como vendida: no se desactiva', async () => {
    const { ids, pedido } = await apartadas(1);
    await vender.agregar(hotel.centro, pedido(1));
    expect(codigo(await habitaciones.cambiarEstado(hotel.centro, ids[0]!, 'inactiva'))).toBe(
      'habitacion.con_reservas',
    );
  });
});

describe('lo que la base no deja hacer con lo confirmado', () => {
  const tocar = (quien: typeof hotel.centro, bloqueoId: string, confirmada: boolean) =>
    ejecutor.ejecutar(contextoDe(quien), async (tx) => {
      const { rowCount } = await tx.execute(sql`
        UPDATE habitaciones_apartadas SET confirmada = ${confirmada} WHERE bloqueo_id = ${bloqueoId}`);
      return rowCount;
    });

  it('ni deshacerlo, ni confirmarlo desde otra sede, ni venderla dos veces', async () => {
    const { ids, bloqueoId, pedido } = await apartadas(1);
    expect(await tocar(hotel.playa, bloqueoId, true)).toBe(0);
    await expect(tocar(hotel.centro, bloqueoId, false)).rejects.toThrow();
    await vender.agregar(hotel.centro, pedido(1));
    expect(await tocar(hotel.centro, bloqueoId, false)).toBe(0);
    await expect(insertar(ids[0]!, dia(10), dia(12))).rejects.toMatchObject({ code: '23P01' });
    const { rows } = await s.admin.pool.query('SELECT soltado FROM bloqueos WHERE id = $1', [
      bloqueoId,
    ]);
    expect(rows).toEqual([{ soltado: true }]);
  });
});
