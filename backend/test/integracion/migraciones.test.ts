import { afterAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from './base-datos-prueba';

const conexion = conectarBasePrueba();
afterAll(() => conexion.pool.end());

describe('migraciones aplicadas', () => {
  it('registra cada migración en la tabla de control de Drizzle', async () => {
    const { rows } = await conexion.pool.query<{ total: string }>(
      'SELECT count(*)::text AS total FROM drizzle.__drizzle_migrations',
    );
    expect(Number(rows[0]?.total)).toBeGreaterThanOrEqual(1);
  });

  it('instala btree_gist y pgcrypto', async () => {
    const { rows } = await conexion.pool.query<{ extname: string }>(
      "SELECT extname FROM pg_extension WHERE extname IN ('btree_gist', 'pgcrypto') ORDER BY extname",
    );
    expect(rows.map((fila) => fila.extname)).toEqual(['btree_gist', 'pgcrypto']);
  });

  it('gen_random_uuid funciona', async () => {
    const { rows } = await conexion.pool.query<{ id: string }>(
      'SELECT gen_random_uuid()::text AS id',
    );
    expect(rows[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
