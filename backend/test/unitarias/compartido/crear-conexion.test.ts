import { describe, expect, it, vi } from 'vitest';
import { crearConexion } from '../../../src/compartido/infraestructura/base-datos/crear-conexion';

const URL_BD = 'postgresql://u:c@127.0.0.1:1/bd';

describe('crearConexion', () => {
  it('crea pool y cliente de Drizzle sin conectarse todavía', async () => {
    const conexion = crearConexion(URL_BD);
    expect(conexion.pool.totalCount).toBe(0);
    expect(conexion.db).toBeDefined();
    await conexion.pool.end();
  });

  it('avisa los errores de conexiones inactivas en vez de tumbar el proceso', async () => {
    const alErrorInactivo = vi.fn();
    const conexion = crearConexion(URL_BD, { alErrorInactivo, limiteConsultaMs: 0 });
    conexion.pool.emit('error', new Error('terminating connection'));
    expect(alErrorInactivo).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'terminating connection' }),
    );
    const sinManejador = crearConexion(URL_BD);
    expect(() => sinManejador.pool.emit('error', new Error('x'))).not.toThrow();
    await Promise.all([conexion.pool.end(), sinManejador.pool.end()]);
  });
});
