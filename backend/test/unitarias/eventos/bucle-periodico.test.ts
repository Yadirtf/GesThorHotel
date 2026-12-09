import { afterEach, describe, expect, it, vi } from 'vitest';
import { BuclePeriodico } from '../../../src/compartido/infraestructura/eventos/bucle-periodico';

const OPCIONES = { nombre: 'Prueba', intervaloMs: 1_000, intervaloMaximoMs: 8_000, lote: 10 };

describe('BuclePeriodico', () => {
  afterEach(() => vi.useRealTimers());

  it('sigue de inmediato con lote lleno, espera el intervalo con poco trabajo y se detiene', async () => {
    vi.useFakeTimers();
    const respuestas = [10, 3];
    const tarea = vi.fn(() => Promise.resolve(respuestas.shift() ?? 0));
    const bucle = new BuclePeriodico(tarea, { warn: vi.fn() }, OPCIONES);
    bucle.iniciar();
    await vi.advanceTimersByTimeAsync(1);
    expect(tarea).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tarea).toHaveBeenCalledTimes(3);
    await bucle.detener();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tarea).toHaveBeenCalledTimes(3);
  });

  it('sin trabajo espera el doble cada vez hasta el tope, y vuelve al intervalo cuando hay', async () => {
    vi.useFakeTimers();
    let pendientes = 0;
    const tarea = vi.fn(() => Promise.resolve(pendientes));
    const bucle = new BuclePeriodico(tarea, { warn: vi.fn() }, OPCIONES);
    bucle.iniciar();
    await vi.advanceTimersByTimeAsync(1); // 1.ª vuelta: espera 2 s
    await vi.advanceTimersByTimeAsync(2_000); // 2.ª: espera 4 s
    await vi.advanceTimersByTimeAsync(4_000); // 3.ª: espera 8 s
    await vi.advanceTimersByTimeAsync(8_000); // 4.ª: sigue en 8 s (tope)
    expect(tarea).toHaveBeenCalledTimes(4);
    pendientes = 1;
    await vi.advanceTimersByTimeAsync(8_000); // 5.ª con trabajo: vuelve a 1 s
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tarea).toHaveBeenCalledTimes(6);
    await bucle.detener();
  });

  it('si falla avisa solo el tipo de error y espera cada vez más, hasta 1 minuto', async () => {
    vi.useFakeTimers();
    const avisos = { warn: vi.fn() };
    const tarea = vi.fn(() => Promise.reject(new Error('conexión a 10.0.0.1')));
    const bucle = new BuclePeriodico(tarea, avisos, OPCIONES);
    bucle.iniciar();
    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(1_990); // primer fallo: espera 2 s
    expect(tarea).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(20);
    expect(tarea).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(tarea.mock.calls.length).toBeLessThan(20);
    expect(avisos.warn).toHaveBeenCalledWith('Prueba falló: Error');
    await bucle.detener();
  });
});
