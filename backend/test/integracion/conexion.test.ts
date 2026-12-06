import { afterAll, describe, expect, it } from 'vitest';
import { crearConexion } from '../../src/compartido/infraestructura/base-datos/crear-conexion';
import { SondaBaseDatos } from '../../src/modulos/salud/infraestructura/sonda-base-datos';
import { conectarBasePrueba } from './base-datos-prueba';

const conexion = conectarBasePrueba();
afterAll(() => conexion.pool.end());

describe('conexión real a PostgreSQL', () => {
  it('la sonda de salud reporta ok', async () => {
    await expect(new SondaBaseDatos(conexion).revisar()).resolves.toEqual({
      nombre: 'base-datos',
      estado: 'ok',
    });
  });

  it('corta consultas que superan el límite de tiempo', async () => {
    const lenta = crearConexion(process.env.DATABASE_URL ?? '', { limiteConsultaMs: 200 });
    await expect(lenta.pool.query('SELECT pg_sleep(2)')).rejects.toMatchObject({ code: '57014' });
    await lenta.pool.end();
  });

  it('la sonda reporta caido con credenciales inválidas, sin exponer el error', async () => {
    const url = new URL(process.env.DATABASE_URL ?? '');
    url.password = 'clave-incorrecta';
    url.username = 'usuario_que_no_existe';
    const mala = crearConexion(url.toString());
    await expect(new SondaBaseDatos(mala).revisar()).resolves.toEqual({
      nombre: 'base-datos',
      estado: 'caido',
    });
    await mala.pool.end();
  });
});
