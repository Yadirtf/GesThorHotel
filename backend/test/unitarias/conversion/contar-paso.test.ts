import { describe, expect, it, vi } from 'vitest';
import { Semaforo } from '../../../src/compartido/infraestructura/concurrencia/semaforo';
import { ContarPaso } from '../../../src/modulos/conversion/aplicacion/contar-paso';

/** Contar un paso del armador (#83, ADR-0022): nunca le quita conexiones a un hotel. */
function armar(sumar: () => Promise<boolean>) {
  let ahora = 0;
  const avisar = vi.fn();
  const conteo = { sumar: vi.fn(sumar), totales: () => Promise.reject(new Error('no se lee')) };
  const contar = new ContarPaso(
    conteo,
    new Semaforo({ maximo: 2, enEspera: 0, esperaMs: 1000 }),
    { ahora: () => new Date(ahora) },
    avisar,
  );
  return { contar, conteo, avisar, pasar: (ms: number) => (ahora += ms) };
}

describe('contar un paso', () => {
  it('con muchos a la vez solo dos llegan a la base; el resto se descarta sin error', async () => {
    const pendientes: (() => void)[] = [];
    const { contar, conteo } = armar(
      () => new Promise((listo) => pendientes.push(() => listo(true))),
    );
    const todos = Array.from({ length: 50 }, () => contar.ejecutar('armador-abierto'));
    await Promise.all(todos.slice(2));
    expect(conteo.sumar).toHaveBeenCalledTimes(2);
    pendientes.forEach((listo) => listo());
    await Promise.all(todos);
    const otro = contar.ejecutar('armador-abierto');
    await vi.waitFor(() => {
      expect(conteo.sumar).toHaveBeenCalledTimes(3);
    });
    pendientes.at(-1)?.();
    await otro;
  });

  it('avisa de lo descartado una vez por minuto, no una por petición', async () => {
    const { contar, avisar, pasar } = armar(() => Promise.resolve(false));
    for (let i = 0; i < 10; i++) await contar.ejecutar('armador-precio');
    expect(avisar.mock.calls).toEqual([[1]]);
    pasar(60_000);
    await contar.ejecutar('armador-precio');
    expect(avisar.mock.calls).toEqual([[1], [10]]);
  });

  it('una avería de la base no se esconde', async () => {
    const { contar, avisar } = armar(() => Promise.reject(new Error('sin conexión')));
    await expect(contar.ejecutar('cuenta-creada')).rejects.toThrow('sin conexión');
    expect(avisar).not.toHaveBeenCalled();
  });
});
