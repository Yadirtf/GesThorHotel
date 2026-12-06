import { describe, expect, it, vi } from 'vitest';
import type { ConexionBaseDatos } from '../../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import { SondaBaseDatos } from '../../../src/modulos/salud/infraestructura/sonda-base-datos';

const conexionCon = (query: () => Promise<unknown>): ConexionBaseDatos =>
  ({ pool: { query: vi.fn(query) } }) as unknown as ConexionBaseDatos;

describe('SondaBaseDatos', () => {
  it('reporta no-configurado sin conexión', async () => {
    await expect(new SondaBaseDatos(null).revisar()).resolves.toEqual({
      nombre: 'base-datos',
      estado: 'no-configurado',
    });
  });

  it('reporta ok si SELECT 1 responde', async () => {
    const sonda = new SondaBaseDatos(conexionCon(() => Promise.resolve({ rows: [] })));
    expect((await sonda.revisar()).estado).toBe('ok');
  });

  it('reporta caido sin exponer el error del driver', async () => {
    const sonda = new SondaBaseDatos(
      conexionCon(() => Promise.reject(new Error('password authentication failed'))),
    );
    expect(await sonda.revisar()).toEqual({ nombre: 'base-datos', estado: 'caido' });
  });
});
