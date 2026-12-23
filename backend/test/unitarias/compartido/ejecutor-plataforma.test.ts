import { describe, expect, it, vi } from 'vitest';
import type { ConexionBaseDatos } from '../../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import { crearEjecutorPlataforma } from '../../../src/compartido/infraestructura/base-datos/crear-ejecutor-plataforma';

/** Una base que dice con qué rol se entró. `caida` hace fallar las primeras consultas. */
function base(usuario: string, { saltaRls = false, caida = 0 } = {}) {
  let fallos = caida;
  const query = vi.fn((consulta: unknown) => {
    if (fallos > 0) {
      fallos -= 1;
      return Promise.reject(new Error('caída'));
    }
    const texto = typeof consulta === 'string' ? consulta : JSON.stringify(consulta);
    return Promise.resolve({
      rows: [texto.includes('AS usuario') ? { usuario } : { salta_rls: saltaRls, saltaRls }],
    });
  });
  const transaction = vi.fn((trabajo: (tx: unknown) => unknown) => trabajo('tx'));
  return {
    transaction,
    conexion: { pool: { query }, db: { transaction } } as unknown as ConexionBaseDatos,
  };
}

describe('crearEjecutorPlataforma', () => {
  it('ejecuta con el rol del despachador', async () => {
    const avisos = { warn: vi.fn() };
    const { conexion, transaction } = base('gesthor_worker');
    const ejecutor = await crearEjecutorPlataforma(conexion, avisos);
    await expect(ejecutor?.ejecutar((tx) => Promise.resolve(tx))).resolves.toBe('tx');
    expect(transaction).toHaveBeenCalledOnce();
    expect(avisos.warn).not.toHaveBeenCalled();
  });

  it('no se entrega con otro rol, ni con uno que se salta RLS', async () => {
    const avisos = { warn: vi.fn() };
    expect(await crearEjecutorPlataforma(base('neondb_owner').conexion, avisos)).toBeNull();
    const salta = base('gesthor_worker', { saltaRls: true });
    expect(await crearEjecutorPlataforma(salta.conexion, avisos)).toBeNull();
    expect(avisos.warn).toHaveBeenCalledTimes(2);
    expect(await crearEjecutorPlataforma(null, avisos)).toBeNull();
  });

  it('si la base no responde al arrancar, revisa el rol antes del primer uso', async () => {
    const avisos = { warn: vi.fn() };
    const malo = base('neondb_owner', { caida: 1 });
    const ejecutor = await crearEjecutorPlataforma(malo.conexion, avisos);
    await expect(ejecutor?.ejecutar(() => Promise.resolve(1))).rejects.toThrow(/gesthor_worker/);
    expect(malo.transaction).not.toHaveBeenCalled();

    const bueno = await crearEjecutorPlataforma(
      base('gesthor_worker', { caida: 1 }).conexion,
      avisos,
    );
    await expect(bueno?.ejecutar(() => Promise.resolve(1))).resolves.toBe(1);
  });
});
