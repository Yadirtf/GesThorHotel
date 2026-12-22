import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import { crearRenovador } from './renovador';

const T0 = new Date('2026-12-15T12:00:00Z');
const en = (ms: number) => new Date(T0.getTime() + ms);

function casos(renovar: CasosSesion['renovar']): CasosSesion {
  return {
    entrar: vi.fn(),
    pareceCompartido: vi.fn(),
    personas: vi.fn(),
    entrarConPin: vi.fn(),
    verificarCodigo: vi.fn(),
    activarSegundoFactor: vi.fn(),
    recuperar: vi.fn(),
    salir: vi.fn(),
    perfil: vi.fn(),
    abandonar: vi.fn(),
    olvidar: vi.fn(),
    renovar,
  };
}

describe('crearRenovador', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renueva un minuto antes de vencer y vuelve a programarse con el nuevo vencimiento', async () => {
    const renovar = vi.fn<CasosSesion['renovar']>().mockResolvedValue(exito(en(20 * 60_000)));
    const r = crearRenovador(casos(renovar), vi.fn());
    r.programar(en(10 * 60_000));
    await vi.advanceTimersByTimeAsync(9 * 60_000 - 1);
    expect(renovar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(renovar).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(renovar).toHaveBeenCalledTimes(2);
  });

  it('sin conexión reintenta en 30 s; si la sesión terminó, avisa y se detiene', async () => {
    const renovar = vi
      .fn<CasosSesion['renovar']>()
      .mockResolvedValueOnce(fallo({ tipo: 'sin-conexion' }))
      .mockResolvedValueOnce(fallo({ tipo: 'terminada' }));
    const alTerminar = vi.fn();
    const r = crearRenovador(casos(renovar), alTerminar);
    r.programar(en(65_000));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(alTerminar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(alTerminar).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(renovar).toHaveBeenCalledTimes(2);
  });

  it('un fallo pasajero del servidor (503, 500, límite) se reintenta y no saca a nadie', async () => {
    const renovar = vi
      .fn<CasosSesion['renovar']>()
      .mockResolvedValueOnce(fallo({ tipo: 'no-disponible' }))
      .mockResolvedValueOnce(fallo({ tipo: 'inesperado' }))
      .mockResolvedValueOnce(exito(en(30 * 60_000)));
    const alTerminar = vi.fn();
    crearRenovador(casos(renovar), alTerminar).programar(en(65_000));
    await vi.advanceTimersByTimeAsync(5_000 + 30_000 + 30_000);
    expect(renovar).toHaveBeenCalledTimes(3);
    expect(alTerminar).not.toHaveBeenCalled();
  });

  it('al volver a la pestaña con el token casi vencido renueva ya; null lo detiene todo', async () => {
    const renovar = vi.fn<CasosSesion['renovar']>().mockResolvedValue(exito(en(20 * 60_000)));
    const r = crearRenovador(casos(renovar), vi.fn());
    r.programar(en(10 * 60_000));
    r.revisarAlVolver();
    await vi.advanceTimersByTimeAsync(0);
    expect(renovar).not.toHaveBeenCalled();
    vi.setSystemTime(en(9 * 60_000 + 59_000));
    r.revisarAlVolver();
    await vi.advanceTimersByTimeAsync(0);
    expect(renovar).toHaveBeenCalledOnce();
    r.programar(null);
    r.revisarAlVolver();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(renovar).toHaveBeenCalledOnce();
  });
});
