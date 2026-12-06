import { describe, expect, it, vi } from 'vitest';
import { SondaBaseDatos } from '../../../src/modulos/salud/infraestructura/sonda-base-datos';

const conexionCon = (consulta: () => Promise<unknown>) => {
  const comprobar = vi.fn(consulta);
  return async (): Promise<void> => {
    await comprobar();
  };
};

describe('SondaBaseDatos', () => {
  it('reporta no-configurado sin conexión', async () => {
    await expect(new SondaBaseDatos(null).revisar()).resolves.toEqual({
      nombre: 'base-datos',
      estado: 'no-configurado',
    });
  });

  it('reporta ok si la base responde', async () => {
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
