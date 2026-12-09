import { afterAll, describe, expect, it, vi } from 'vitest';
import { crearConexion } from '../../../src/compartido/infraestructura/base-datos/crear-conexion';
import { crearEjecutorPlataforma } from '../../../src/compartido/infraestructura/base-datos/crear-ejecutor-plataforma';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp } from '../rls/conexion-como-app';

/** El despachador solo trabaja con gesthor_worker: ni con el dueño ni con el rol de la API. */
const admin = conectarBasePrueba();
const app = conectarComoApp();
const worker = conectarComoApp('gesthor_worker');
const caida = crearConexion('postgresql://nadie:x@127.0.0.1:1/nada', { maximoConexiones: 1 });
afterAll(() =>
  Promise.all([admin.pool.end(), app.pool.end(), worker.pool.end(), caida.pool.end()]),
);

describe('crearEjecutorPlataforma', () => {
  it('entrega el ejecutor con gesthor_worker', async () => {
    const avisos = { warn: vi.fn() };
    const ejecutor = await crearEjecutorPlataforma(worker, avisos);
    await expect(ejecutor?.ejecutar(() => Promise.resolve(7))).resolves.toBe(7);
    expect(avisos.warn).not.toHaveBeenCalled();
  });

  it('no lo entrega con un rol que se salta RLS ni con otro rol de la aplicación', async () => {
    const avisos = { warn: vi.fn() };
    expect(await crearEjecutorPlataforma(admin, avisos)).toBeNull();
    expect(await crearEjecutorPlataforma(app, avisos)).toBeNull();
    expect(avisos.warn).toHaveBeenCalledWith(expect.stringContaining('gesthor_worker'));
    expect(await crearEjecutorPlataforma(null, avisos)).toBeNull();
  });

  it('si la base no responde al arrancar, no ejecuta nada hasta verificar el rol', async () => {
    const avisos = { warn: vi.fn() };
    const ejecutor = await crearEjecutorPlataforma(caida, avisos);
    const trabajo = vi.fn(() => Promise.resolve(1));
    await expect(ejecutor?.ejecutar(trabajo)).rejects.toThrow();
    expect(trabajo).not.toHaveBeenCalled();
    expect(avisos.warn).toHaveBeenCalledWith(expect.stringContaining('se verificará'));
  });
});
