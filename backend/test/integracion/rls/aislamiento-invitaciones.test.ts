import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';
import { sembrarEmpresas, sembrarMiembro } from './semillas';

/**
 * Aislamiento de public.invitaciones (#61 parte B). Además de RLS por empresa, gesthor_app no puede marcar una
 * invitación como aceptada ni elegir su miembro: eso solo lo hace aceptar_invitacion, y de eso depende que
 * nadie cuelgue una cuenta ajena de su empresa.
 */
const app = conectarComoApp();
const enA = contexto(IDS.empresaA, IDS.sedeA1);
const enB = contexto(IDS.empresaB, IDS.sedeB1);
const invitacion = randomUUID();
let miembroA = '';

beforeAll(async () => {
  await sembrarEmpresas();
  const admin = conectarBasePrueba();
  try {
    const cuenta = await sembrarMiembro(IDS.empresaA, { esDueno: true });
    const { rows } = await admin.pool.query<{ id: string }>(
      'SELECT id FROM miembros WHERE cuenta_id = $1',
      [cuenta],
    );
    miembroA = rows[0]!.id;
  } finally {
    await admin.pool.end();
  }
  await ejecutarEnEmpresa(app, enA, (tx) =>
    tx.execute(sql`INSERT INTO invitaciones (empresa_id, id, nombre, usuario, roles, creada_por, vence_en)
      VALUES (${IDS.empresaA}, ${invitacion}, 'Ana Prueba', 'ana.prueba', '[{"sedeId":"x","rol":"recepcion"}]',
              ${miembroA}, now() + interval '72 hours')`),
  );
});
afterAll(() => app.pool.end());

const visibles = (ctx: typeof enA) =>
  ejecutarEnEmpresa(app, ctx, async (tx) => {
    const { rows } = await tx.execute<{ id: string }>(sql`SELECT id FROM invitaciones`);
    return rows.map((r) => r.id);
  });

describe('aislamiento de invitaciones', () => {
  it('cada empresa ve solo sus invitaciones; sin contexto, nada', async () => {
    expect(await visibles(enA)).toContain(invitacion);
    expect(await visibles(enB)).not.toContain(invitacion);
    expect((await app.pool.query('SELECT 1 FROM invitaciones')).rows).toEqual([]);
  });

  it('otra empresa no anula ni borra invitaciones ajenas', async () => {
    const tocadas = await ejecutarEnEmpresa(app, enB, async (tx) => {
      const r = await tx.execute(sql`UPDATE invitaciones SET estado = 'anulada'`);
      return r.rowCount ?? 0;
    });
    expect(tocadas).toBe(0);
    await expect(
      ejecutarEnEmpresa(app, enB, (tx) => tx.execute(sql`DELETE FROM invitaciones`)),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('gesthor_app no marca aceptada ni elige el miembro', async () => {
    await expect(
      ejecutarEnEmpresa(app, enA, (tx) =>
        tx.execute(sql`UPDATE invitaciones SET miembro_id = ${miembroA}, aceptada_en = now()`),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    await expect(
      ejecutarEnEmpresa(app, enA, (tx) =>
        tx.execute(sql`UPDATE invitaciones SET estado = 'aceptada'`),
      ),
    ).rejects.toMatchObject({ cause: { code: '23514' } });
  });

  it('gesthor_app no inserta un miembro con una cuenta ajena', async () => {
    const otra = await sembrarMiembro(IDS.empresaB);
    await expect(
      ejecutarEnEmpresa(app, enA, (tx) =>
        tx.execute(
          sql`INSERT INTO miembros (empresa_id, cuenta_id) VALUES (${IDS.empresaA}, ${otra})`,
        ),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('el enlace dura como mucho 72 h y solo sale de una invitación pendiente', async () => {
    const emitir = (id: string, vence: string) =>
      ejecutarEnEmpresa(app, enA, (tx) =>
        tx.execute(sql`SELECT plataforma.emitir_token_invitacion(${id},
          decode(repeat('ab', 32), 'hex'), now() + ${vence}::interval)`),
      );
    await expect(emitir(invitacion, '1 year')).rejects.toMatchObject({ cause: { code: '42501' } });
    await expect(emitir(randomUUID(), '1 hour')).rejects.toMatchObject({
      cause: { code: '42501' },
    });
    await expect(emitir(invitacion, '72 hours')).resolves.toBeDefined();
  });

  it('una invitación anulada no vuelve a pendiente', async () => {
    await ejecutarEnEmpresa(app, enA, (tx) =>
      tx.execute(sql`UPDATE invitaciones SET estado = 'anulada' WHERE id = ${invitacion}`),
    );
    await expect(
      ejecutarEnEmpresa(app, enA, (tx) =>
        tx.execute(sql`UPDATE invitaciones SET estado = 'pendiente' WHERE id = ${invitacion}`),
      ),
    ).rejects.toMatchObject({ cause: { code: '23514' } });
  });
});
