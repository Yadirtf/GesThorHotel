import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { codigo, habitaciones, s } from './apoyo-habitaciones';
import {
  dia,
  ejecutor,
  estadiasDe,
  hotel,
  insertar,
  libres,
  crear,
  otraInstancia,
  pedido,
  tipoCon,
} from './apoyo-reservas';

/** Disponibilidad sobre la base real (#73): exclusión, ventas a la vez y choques con el inventario. */
describe('una habitación nunca se vende dos veces', () => {
  it('dos a la vez por la última, en la misma o en otra instancia: una la recibe', async () => {
    for (const otra of [crear, otraInstancia]) {
      const { tipoId, ids } = await tipoCon(1);
      const r = await Promise.all(
        [crear, otra].map((caso) => caso.ejecutar(hotel.centro, pedido(tipoId))),
      );
      expect(r.map(codigo).sort()).toEqual(['disponibilidad.agotada', 'ok']);
      expect(await estadiasDe(ids)).toEqual(ids);
      expect(await libres(tipoId)).toBe(0);
    }
  });

  it('quince a la vez sobre diez: se venden las diez, ninguna repetida', async () => {
    const { tipoId, ids } = await tipoCon(10);
    const r = await Promise.all(
      Array.from({ length: 15 }, (_, i) =>
        (i % 2 ? crear : otraInstancia).ejecutar(hotel.centro, pedido(tipoId)),
      ),
    );
    const codigos = r.map(codigo);
    expect(codigos.filter((c) => c === 'ok')).toHaveLength(10);
    expect(codigos.filter((c) => c === 'disponibilidad.agotada')).toHaveLength(5);
    expect((await estadiasDe(ids)).sort()).toEqual([...ids].sort());
  });

  it('la base lo impide aunque se escriba por fuera de la aplicación', async () => {
    const { ids } = await tipoCon(1);
    const id = ids[0]!;
    const r = await Promise.allSettled([
      insertar(id, '2027-05-01', '2027-05-05'),
      insertar(id, '2027-05-04', '2027-05-06'),
    ]);
    const rechazo = r.find((x) => x.status === 'rejected')?.reason as { code: string };
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(['23P01', '40P01']).toContain(rechazo.code);
    await insertar(id, '2027-05-06', '2027-05-08');
    await expect(insertar(id, '2027-05-07', '2027-05-08')).rejects.toMatchObject({
      constraint: 'estadias_sin_cruces',
    });
    for (const [desde, hasta] of [
      ['2027-06-01', '2027-06-01'],
      ['2027-06-01', '2028-06-02'],
      ['2027-06-01', 'infinity'],
      ['2019-12-31', '2020-01-02'],
    ] as const) {
      await expect(insertar(id, desde, hasta)).rejects.toMatchObject({
        constraint: 'estadias_fechas',
      });
    }
  });

  it('el mismo pedido dos veces a la vez es una sola reserva, también en la última habitación', async () => {
    for (const cuantas of [1, 2]) {
      const { tipoId, ids } = await tipoCon(cuantas);
      const p = pedido(tipoId);
      const r = await Promise.all(
        [crear, otraInstancia].map((caso) => caso.ejecutar(hotel.centro, p)),
      );
      expect(r.map(codigo)).toEqual(['ok', 'ok']);
      expect(r[0]).toEqual(r[1]);
      expect(await estadiasDe(ids)).toHaveLength(1);
    }
  });
});

describe('disponibilidad en PostgreSQL', () => {
  it('cuenta por tipo las que están libres todas las noches; no cuenta inactivas ni otras sedes', async () => {
    const { tipoId, ids } = await tipoCon(3);
    expect(codigo(await crear.ejecutar(hotel.centro, pedido(tipoId, 10, 12)))).toBe('ok');
    expect(await libres(tipoId, 12, 14)).toBe(3);
    expect(await libres(tipoId, 8, 10)).toBe(3);
    expect(await libres(tipoId, 11, 13)).toBe(2);
    expect(await libres(tipoId, 1, 40)).toBe(2);
    expect(codigo(await habitaciones.cambiarEstado(hotel.centro, ids[2]!, 'inactiva'))).toBe('ok');
    expect(await libres(tipoId)).toBe(1);
    expect(await libres(tipoId, 10, 12, hotel.playa)).toBeUndefined();
    const ajena = await crear.ejecutar(hotel.playa, pedido(tipoId, 20, 21));
    expect(codigo(ajena)).toBe('disponibilidad.agotada');
  });

  it('la consulta usa el índice de salida con RLS puesto', async () => {
    const { centro } = hotel;
    // Un año de ventas y estadísticas al día: con la tabla casi vacía, el plan depende del azar.
    const { ids } = await tipoCon(20);
    await s.admin.pool.query(
      `WITH v AS (SELECT h.*, gen_random_uuid() AS reserva, g, row_number() OVER () AS n
                    FROM habitaciones h, generate_series(1, 180) g WHERE h.id = ANY($1)),
       r AS (INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
             SELECT empresa_id, sede_id, reserva, 2000000000 + n, tipo_id, 1, 1 FROM v)
       INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
       SELECT empresa_id, sede_id, gen_random_uuid(), id, $2::date + 2 * g, $2::date + 2 * g + 2, reserva FROM v`,
      [ids, dia(-300)],
    );
    await s.admin.pool.query('ANALYZE estadias');
    const plan = await ejecutor.ejecutar(
      {
        empresaId: hotel.empresaId,
        sedeActivaId: centro.acceso.sedeActivaId,
        sedesPermitidas: [centro.acceso.sedeActivaId],
        usuarioId: centro.cuentaId,
      } as unknown as Parameters<EjecutorEmpresa['ejecutar']>[0],
      async (tx) => {
        const { rows } = await tx.execute(sql`EXPLAIN SELECT DISTINCT habitacion_id FROM estadias
          WHERE empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id()
            AND salida > ${dia(30)} AND entrada < ${dia(32)}`);
        return JSON.stringify(rows);
      },
    );
    expect(plan).toContain('estadias_por_salida');
    expect(plan).toMatch(/Index Cond: [^"]*salida >/);
  });
});

describe('vender contra cambiar el inventario', () => {
  it('desactivar a la vez que se vende: nunca queda inactiva y vendida', async () => {
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const { tipoId, ids } = await tipoCon(1);
      const id = ids[0]!;
      const vender = () => crear.ejecutar(hotel.centro, pedido(tipoId));
      const apagar = () => habitaciones.cambiarEstado(hotel.centro, id, 'inactiva');
      const r = await Promise.all(vuelta % 2 ? [vender(), apagar()] : [apagar(), vender()]);
      const codigos = r.map(codigo).sort();
      expect([
        ['habitacion.con_reservas', 'ok'],
        ['disponibilidad.agotada', 'ok'],
      ]).toContainEqual(codigos);
    }
  });

  it('una con noches desde hoy no se desactiva; con solo noches pasadas sí, pero no se elimina', async () => {
    const { ids } = await tipoCon(2);
    const [vendida, usada] = [ids[0]!, ids[1]!];
    await insertar(vendida, dia(-1), dia(1));
    await insertar(usada, dia(-2), dia(0));
    const estado = (id: string) => habitaciones.cambiarEstado(hotel.centro, id, 'inactiva');
    expect(codigo(await estado(vendida))).toBe('habitacion.con_reservas');
    expect(codigo(await estado(usada))).toBe('ok');
    expect(codigo(await habitaciones.eliminar(hotel.centro, usada))).toBe(
      'habitacion.con_historia',
    );
  });

  it('cambiar de tipo una vendida la sigue contando ocupada, en el tipo nuevo', async () => {
    const [uno, dos] = [await tipoCon(1), await tipoCon(1)];
    expect(codigo(await crear.ejecutar(hotel.centro, pedido(uno.tipoId)))).toBe('ok');
    const cambio = await habitaciones.editar(hotel.centro, uno.ids[0]!, { tipoId: dos.tipoId });
    expect(codigo(cambio)).toBe('ok');
    expect(await libres(uno.tipoId)).toBeUndefined();
    expect(await libres(dos.tipoId)).toBe(1);
    expect(await libres(dos.tipoId, 20, 22)).toBe(2);
  });
});
