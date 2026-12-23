import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { a, cambiar, guardado, vendida } from './apoyo-cambios';
import { s } from './apoyo-habitaciones';
import { cancelar, dia, ejecutor, hotel, tipoCon } from './apoyo-reservas';

/** Lo que la base no deja hacer al mover una reserva (#85), aunque el código se equivoque. */
describe('lo que la base no deja hacer', () => {
  const comoApp = (
    consultas: readonly ReturnType<typeof sql>[],
    quien: Solicitante = hotel.centro,
  ): Promise<string> =>
    ejecutor
      .ejecutar(contextoDe(quien), async (tx) => {
        let filas = 0;
        for (const consulta of consultas) filas += (await tx.execute(consulta)).rowCount ?? 0;
        return String(filas);
      })
      .catch((e: unknown) => {
        const causa = (e as { cause?: Error }).cause;
        return causa?.message ?? String(e);
      });
  const SIN_SUS_NOCHES = /sus noches no son las que se cobran/;

  it('cambiar las fechas sin sus noches, ni quitar noches sin cambiar las fechas', async () => {
    const { tipoId, ids } = await tipoCon(1);
    const id = await vendida(tipoId, ids[0]!, 10, 13);
    const quitar = sql`DELETE FROM noches_reserva WHERE reserva_id = ${id} AND fecha = ${dia(12)}`;
    const acortar = sql`UPDATE estadias SET salida = ${dia(12)} WHERE reserva_id = ${id}`;
    expect(await comoApp([quitar])).toMatch(SIN_SUS_NOCHES);
    expect(await comoApp([acortar])).toMatch(SIN_SUS_NOCHES);
    expect(await comoApp([acortar, quitar])).toBe('2');
    expect(await comoApp([quitar], hotel.playa)).toBe('0');
  });

  it('quitar noches que ya pasaron o de una cancelada', async () => {
    const { tipoId, ids } = await tipoCon(1);
    const id = await vendida(tipoId, ids[0]!, -1, 2);
    const borrar = sql`DELETE FROM noches_reserva WHERE reserva_id = ${id} AND fecha < ${dia(0)}`;
    expect(await comoApp([borrar])).toBe('0');
    const lejana = await vendida(tipoId, ids[0]!, 20, 22);
    await cancelar.ejecutar(hotel.centro, {
      ...{ reservaId: lejana, motivo: 'huesped', penalidadVista: '0.00' },
    });
    expect(await comoApp([sql`DELETE FROM noches_reserva WHERE reserva_id = ${lejana}`])).toBe('0');
    expect(
      await comoApp([sql`UPDATE estadias SET version = version + 1 WHERE reserva_id = ${lejana}`]),
    ).toBe('0');
  });

  it('si falla cualquier escritura, sigue donde estaba', async () => {
    const { tipoId, ids } = await tipoCon(2);
    const id = await vendida(tipoId, ids[0]!);
    const antes = await guardado(id);
    for (const [cuando, tabla] of [
      ['INSERT', 'noches_reserva'],
      ['DELETE', 'noches_reserva'],
      ['INSERT', 'plataforma.outbox'],
    ] as const) {
      await s.admin.pool.query(
        `CREATE OR REPLACE FUNCTION public.romper_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN IF current_setting('app.empresa_id', true) = '${hotel.empresaId}' THEN RAISE 'rota'; END IF;
         RETURN coalesce(NEW, OLD); END $$;
         CREATE TRIGGER romper_cambio BEFORE ${cuando} ON ${tabla} FOR EACH ROW EXECUTE FUNCTION public.romper_cambio()`,
      );
      try {
        const mover = cambiar.ejecutar(hotel.centro, {
          ...a(id, ids[1]!, 11, 13),
          totalVisto: '240000.00',
        });
        await expect(mover, `${cuando} ${tabla}`).rejects.toThrow();
      } finally {
        await s.admin.pool.query('DROP FUNCTION public.romper_cambio() CASCADE');
      }
      expect(await guardado(id)).toEqual(antes);
    }
  });
});
