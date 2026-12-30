import { describe, expect, it } from 'vitest';

import { Dinero, leerFecha } from '@gesthor/dominio';

import { porDia, porMes } from './filas';
import { type DiaDeOcupacion, diaMasLleno, type EstadoDia, tramoDe } from './ocupacion';

const dia = (
  texto: string,
  vendidas: number,
  habitaciones: number,
  pesos = 0n,
  estado: EstadoDia = 'cerrado',
): DiaDeOcupacion => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new Error(texto);
  const nada = { ocupacion: null, adr: null, revpar: null };
  return { fecha, estado, vendidas, habitaciones, ingreso: Dinero.dePesos(pesos), ...nada };
};

describe('por mes', () => {
  it('suma entre suma, no el promedio de los promedios', () => {
    const [enero, febrero] = porMes([
      dia('2026-01-30', 1, 10, 300_000n),
      dia('2026-01-31', 1, 2, 100_000n),
      dia('2026-02-01', 0, 10),
    ]);
    expect(enero).toMatchObject({ fecha: '2026-01-30', vendidas: 2, habitaciones: 12 });
    expect(enero?.ocupacion).toBe('16.7');
    expect([enero?.adr?.aTexto(), enero?.revpar?.aTexto()]).toEqual(['200000.00', '33333.00']);
    expect([febrero?.ocupacion, febrero?.adr, febrero?.revpar?.aTexto()]).toEqual([
      ...['0.0', null, '0.00'],
    ]);
  });

  it('dice si es estimado o si incluye lo que falta, y no cuenta los días sin datos', () => {
    const filas = porMes([
      dia('2026-01-31', 0, 0, 0n, 'sin-datos'),
      dia('2026-02-01', 1, 2, 1n, 'sin-cerrar'),
      dia('2026-03-01', 1, 2),
      dia('2026-03-02', 1, 2, 1n, 'por-venir'),
      dia('2026-04-01', 1, 2, 1n, 'por-venir'),
    ]);
    expect(filas.map((f) => f.nota)).toEqual(['estimado', 'con-por-venir', 'por-venir']);
    expect(porDia([dia('2026-01-31', 0, 0, 0n, 'sin-datos')])).toEqual([]);
  });
});

describe('el día más lleno', () => {
  it('compara lo lleno, no lo vendido, y solo de los que ya pasaron', () => {
    const dias = [
      dia('2026-01-01', 11, 12),
      dia('2026-01-02', 12, 13),
      dia('2026-01-03', 9, 9, 0n, 'por-venir'),
    ];
    expect(diaMasLleno(dias)?.fecha).toBe('2026-01-02');
    expect(tramoDe(dias)).toEqual({ desde: '2026-01-01', hasta: '2026-01-03' });
  });

  it('con empate, sin ventas o con un solo día no se nombra ninguno', () => {
    expect(diaMasLleno([dia('2026-01-01', 5, 10), dia('2026-01-02', 6, 12)])).toBeNull();
    expect(diaMasLleno([dia('2026-01-01', 0, 10), dia('2026-01-02', 0, 10)])).toBeNull();
    expect(diaMasLleno([])).toBeNull();
    expect(tramoDe([])).toBeNull();
  });
});
