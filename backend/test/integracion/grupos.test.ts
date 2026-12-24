import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { PedidoDeGrupo } from '../../src/modulos/reservas/aplicacion/vender-grupo';
import { codigo, s } from './apoyo-habitaciones';
import { consultarGrupos, crear, dia, hotel, tipoCon, vendedorDeGrupos } from './apoyo-reservas';

const vender = vendedorDeGrupos();
const otra = vendedorDeGrupos();

/** `cuantas` habitaciones de ese tipo por dos noches, a $ 120.000. */
const pedido = (
  tipoId: string,
  cuantas: number,
  cambios: Partial<PedidoDeGrupo> = {},
): PedidoDeGrupo => ({
  grupoId: randomUUID(),
  responsableId: null,
  companiaId: null,
  entrada: dia(10),
  salida: dia(12),
  planId: null,
  habitaciones: Array.from({ length: cuantas }, () => ({
    ...{ reservaId: randomUUID(), tipoId, personas: 2 },
  })),
  totalVisto: `${240_000 * cuantas}.00`,
  ...cambios,
});
const enBase = async (sql: string, ...datos: unknown[]) =>
  (await s.admin.pool.query<{ n: number }>(sql, datos)).rows[0]?.n;
const deTipo = (tipoId: string) =>
  enBase('SELECT count(*)::int AS n FROM reservas WHERE tipo_id = $1', tipoId);

describe('grupos en PostgreSQL (#93)', () => {
  it('vende todas en habitaciones distintas, con números seguidos, y se leen igual', async () => {
    const { tipoId } = await tipoCon(3);
    const p = pedido(tipoId, 3);
    expect(codigo(await vender.crear(hotel.centro, p))).toBe('ok');
    const leido = await consultarGrupos.uno(hotel.centro, p.grupoId, false);
    if (!leido.ok) throw new Error('No se leyó el grupo');
    const numeros = leido.valor.reservas.map((r) => r.numero);
    expect(numeros).toEqual([0, 1, 2].map((i) => (numeros[0] ?? 0) + i));
    // Cada reserva quedó con el número de su lugar en el pedido.
    expect(leido.valor.reservas.map((r) => r.reservaId)).toEqual(
      p.habitaciones.map((h) => h.reservaId),
    );
    expect(leido.valor.total.aTexto()).toBe('720000.00');
    const distintas = await enBase(
      `SELECT count(DISTINCT e.habitacion_id)::int AS n FROM estadias e
         JOIN reservas r ON r.id = e.reserva_id WHERE r.grupo_id = $1`,
      p.grupoId,
    );
    expect(distintas).toBe(3);
    const { grupos } = await consultarGrupos.vigentes(hotel.centro);
    expect(grupos.find((g) => g.grupoId === p.grupoId)).toMatchObject({
      ...{ habitaciones: 3, entrada: dia(10), salida: dia(12), responsable: null },
    });
  });

  it('si no alcanzan no queda nada escrito: ni grupo, ni reservas, ni eventos', async () => {
    const { tipoId } = await tipoCon(2);
    const p = pedido(tipoId, 3);
    expect(codigo(await vender.crear(hotel.centro, p))).toBe('grupo.sin_cupo');
    expect(await deTipo(tipoId)).toBe(0);
    expect(await enBase('SELECT count(*)::int AS n FROM grupos WHERE id = $1', p.grupoId)).toBe(0);
    expect(
      await enBase(
        `SELECT count(*)::int AS n FROM plataforma.outbox WHERE carga::text LIKE '%' || $1 || '%'`,
        p.grupoId,
      ),
    ).toBe(0);
  });

  it('dos grupos y una reserva suelta por las mismas habitaciones: nunca se vende de más', async () => {
    const { tipoId } = await tipoCon(4);
    const suelta = {
      ...{
        reservaId: randomUUID(),
        tipoId,
        personas: 2,
        huespedId: null,
        planId: null,
        companiaId: null,
      },
      ...{ habitacionId: null, entrada: dia(10), salida: dia(12), totalVisto: '240000.00' },
    };
    const codigos = (
      await Promise.all([
        vender.crear(hotel.centro, pedido(tipoId, 3)),
        otra.crear(hotel.centro, pedido(tipoId, 3)),
        crear.ejecutar(hotel.centro, suelta),
      ])
    ).map(codigo);
    expect(codigos.slice(0, 2).filter((c) => c === 'ok')).toHaveLength(1);
    expect(codigos[2]).toBe('ok');
    expect(await deTipo(tipoId)).toBe(4);
  });

  it('el mismo envío dos veces a la vez, desde dos procesos, crea un solo grupo', async () => {
    const { tipoId } = await tipoCon(4);
    const p = pedido(tipoId, 2);
    const codigos = await Promise.all([vender.crear(hotel.centro, p), otra.crear(hotel.centro, p)]);
    expect(codigos.map(codigo)).toEqual(['ok', 'ok']);
    expect(await deTipo(tipoId)).toBe(2);
  });

  it('se agregan habitaciones; desde otra sede el grupo no existe', async () => {
    const { tipoId } = await tipoCon(3);
    const p = pedido(tipoId, 2);
    await vender.crear(hotel.centro, p);
    const mas = pedido(tipoId, 1, { grupoId: p.grupoId });
    expect(codigo(await vender.agregar(hotel.playa, mas))).not.toBe('ok');
    expect(codigo(await consultarGrupos.uno(hotel.playa, p.grupoId, false))).toBe(
      'grupo.no_encontrado',
    );
    expect(codigo(await vender.agregar(hotel.centro, mas))).toBe('ok');
    expect(await deTipo(tipoId)).toBe(3);
  });

  it('la base no deja unir una reserva a un grupo de otra sede', async () => {
    const { tipoId } = await tipoCon(2);
    const p = pedido(tipoId, 2);
    await vender.crear(hotel.centro, p);
    await expect(
      s.admin.pool.query(
        `INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica, grupo_id)
         SELECT empresa_id, sede_id, gen_random_uuid(), 999999, tipo_id, 2, politica, gen_random_uuid()
           FROM reservas WHERE grupo_id = $1 LIMIT 1`,
        [p.grupoId],
      ),
    ).rejects.toMatchObject({ constraint: 'reservas_grupo' });
  });
});
