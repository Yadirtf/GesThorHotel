import type { PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { conectarBasePrueba } from './base-datos-prueba';

const conexion = conectarBasePrueba();
let cliente: PoolClient;

// Demuestra que btree_gist permite la restricción de exclusión que impedirá la sobreventa (EH-09).
beforeAll(async () => {
  cliente = await conexion.pool.connect();
  await cliente.query(`
    CREATE TEMP TABLE estadia_prueba (
      habitacion_id int NOT NULL,
      noches daterange NOT NULL,
      EXCLUDE USING gist (habitacion_id WITH =, noches WITH &&)
    )`);
});

afterAll(async () => {
  cliente.release();
  await conexion.pool.end();
});

const insertar = (habitacion: number, desde: string, hasta: string) =>
  cliente.query('INSERT INTO estadia_prueba VALUES ($1, daterange($2, $3))', [
    habitacion,
    desde,
    hasta,
  ]);

describe('restricción de exclusión por rango de fechas', () => {
  it('permite estadías seguidas en la misma habitación (salida = llegada)', async () => {
    await insertar(204, '2027-01-10', '2027-01-12');
    await expect(insertar(204, '2027-01-12', '2027-01-14')).resolves.toBeDefined();
  });

  it('rechaza estadías que se cruzan en la misma habitación', async () => {
    await expect(insertar(204, '2027-01-11', '2027-01-13')).rejects.toMatchObject({
      code: '23P01',
    });
  });

  it('permite las mismas fechas en otra habitación', async () => {
    await expect(insertar(206, '2027-01-11', '2027-01-13')).resolves.toBeDefined();
  });
});
