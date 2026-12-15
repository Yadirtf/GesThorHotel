import { afterEach, describe, expect, it, vi } from 'vitest';
import { Semaforo } from '../../../src/compartido/infraestructura/concurrencia/semaforo';
import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';

/** Trabajo que no termina hasta que la prueba lo suelta. */
const trabajoPendiente = () => {
  let soltar: () => void = () => undefined;
  const promesa = new Promise<string>((resolver) => {
    soltar = () => resolver('hecho');
  });
  return { promesa, soltar };
};

describe('Semaforo', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('corre a lo sumo `maximo` a la vez y pasa el turno en orden al terminar', async () => {
    const semaforo = new Semaforo({ maximo: 2, enEspera: 5, esperaMs: 1_000 });
    const trabajos = Array.from({ length: 3 }, trabajoPendiente);
    const empezados: number[] = [];
    const resultados = trabajos.map((t, i) =>
      semaforo.ejecutar(() => {
        empezados.push(i);
        return t.promesa;
      }),
    );
    await Promise.resolve();
    expect(empezados).toEqual([0, 1]);
    trabajos[0]?.soltar();
    await resultados[0];
    await Promise.resolve();
    expect(empezados).toEqual([0, 1, 2]);
    trabajos[1]?.soltar();
    trabajos[2]?.soltar();
    expect(await Promise.all(resultados)).toEqual(['hecho', 'hecho', 'hecho']);
  });

  it('con la cola llena rechaza de inmediato con 503 reintentable', async () => {
    const semaforo = new Semaforo({ maximo: 1, enEspera: 1, esperaMs: 2_500 });
    const ocupado = trabajoPendiente();
    const primero = semaforo.ejecutar(() => ocupado.promesa);
    const enCola = semaforo.ejecutar(() => Promise.resolve('segundo'));
    const rechazo = await semaforo
      .ejecutar(() => Promise.resolve('tercero'))
      .catch((e: unknown) => e);
    expect(rechazo).toBeInstanceOf(ServicioSaturado);
    expect((rechazo as ServicioSaturado).segundosReintento).toBe(3);
    ocupado.soltar();
    expect([await primero, await enCola]).toEqual(['hecho', 'segundo']);
  });

  it('el que espera demasiado sale de la cola con 503 y no toma un turno después', async () => {
    vi.useFakeTimers();
    const semaforo = new Semaforo({ maximo: 1, enEspera: 5, esperaMs: 1_000 });
    const ocupado = trabajoPendiente();
    const primero = semaforo.ejecutar(() => ocupado.promesa);
    const tardio = vi.fn(() => Promise.resolve('tarde'));
    const esperando = semaforo.ejecutar(tardio).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(1_001);
    expect(await esperando).toBeInstanceOf(ServicioSaturado);
    ocupado.soltar();
    await primero;
    expect(tardio).not.toHaveBeenCalled();
    // El cupo quedó libre: el siguiente corre sin esperar.
    expect(await semaforo.ejecutar(() => Promise.resolve('libre'))).toBe('libre');
  });

  it('libera el cupo aunque el trabajo falle', async () => {
    const semaforo = new Semaforo({ maximo: 1, enEspera: 0, esperaMs: 10 });
    await expect(semaforo.ejecutar(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(await semaforo.ejecutar(() => Promise.resolve('sigue'))).toBe('sigue');
  });
});
