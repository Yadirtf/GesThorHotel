import { Dinero, diasEntre } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { calcularEstadia } from '../../../src/modulos/tarifas/dominio/calcular-estadia';
import type { Tarifario } from '../../../src/modulos/tarifas/dominio/tarifario';
import { fecha, precio, temporada, uuid } from './tarifas-en-memoria';

const TARIFARIO: Tarifario = {
  base: [precio(1, 120_000n), precio(2, 210_000n)],
  planes: [],
  temporadas: [
    temporada(10, '2026-12-15', '2027-01-15'),
    temporada(11, '2027-01-20', '2027-01-22', 150_000n),
  ],
};
const estadia = (entrada: string, salida: string, tipo = 1, tarifario = TARIFARIO) =>
  calcularEstadia(
    {
      tipoId: uuid(tipo),
      personas: 2,
      capacidad: 2,
      entrada: fecha(entrada),
      salida: fecha(salida),
    },
    tarifario,
  );
const pesos = (r: ReturnType<typeof estadia>) =>
  r.ok ? r.valor.noches.map((n) => n.precio.centavos / 100_000n) : r.error.codigo;

describe('calcularEstadia', () => {
  it('cobra cada noche al precio de su día, sin la noche de salida', () => {
    expect(pesos(estadia('2026-12-13', '2026-12-17'))).toEqual([120n, 120n, 180n, 180n]);
    // La última noche de la temporada es la del 15; el 16 ya rige el normal.
    expect(pesos(estadia('2027-01-15', '2027-01-17'))).toEqual([180n, 120n]);
    expect(pesos(estadia('2026-12-14', '2026-12-15'))).toEqual([120n]);
  });

  it('pasa por dos temporadas con un hueco en medio', () => {
    const r = estadia('2027-01-15', '2027-01-24');
    expect(pesos(r)).toEqual([180n, 120n, 120n, 120n, 120n, 150n, 150n, 150n, 120n]);
    expect(r.ok && r.valor.noches.map((n) => n.temporadaId)).toEqual([
      uuid(10),
      ...Array<null>(4).fill(null),
      ...Array<string>(3).fill(uuid(11)),
      null,
    ]);
  });

  it('un tipo que la temporada no cambia cobra su precio base', () => {
    const r = estadia('2026-12-20', '2026-12-22', 2);
    expect(r.ok && r.valor.total.aTexto()).toBe('420000.00');
    expect(r.ok && r.valor.noches.every((n) => n.temporadaId === null)).toBe(true);
  });

  it('si falta el precio de una noche no hay total: dice cuáles', () => {
    const sinBase = { ...TARIFARIO, base: [] };
    const toda = estadia('2026-12-15', '2026-12-18', 1, sinBase);
    expect(toda.ok && toda.valor.total.aTexto()).toBe('540000.00');
    const r = estadia('2027-01-15', '2027-01-18', 1, sinBase);
    expect(r).toMatchObject({
      ok: false,
      error: { codigo: 'estadia.sin_precio', sinPrecio: ['2027-01-16', '2027-01-17'] },
    });
    expect(pesos(estadia('2026-12-20', '2026-12-21', 9))).toBe('estadia.sin_precio');
  });

  it('la salida va después de la entrada y hay un máximo de noches', () => {
    expect(pesos(estadia('2027-03-02', '2027-03-02'))).toBe('estadia.fechas_invalidas');
    expect(pesos(estadia('2027-03-02', '2027-03-01'))).toBe('estadia.fechas_invalidas');
    expect(estadia('2028-01-01', '2029-01-01').ok).toBe(true);
    expect(pesos(estadia('2028-01-01', '2029-01-02'))).toBe('estadia.muy_larga');
  });

  it('el total es siempre la suma de sus noches, también en febrero bisiesto', () => {
    for (const [entrada, salida] of [
      ['2028-02-27', '2028-03-02'],
      ['2026-12-01', '2027-02-01'],
      ['2027-06-01', '2027-06-02'],
    ] as const) {
      const r = estadia(entrada, salida);
      if (!r.ok) throw new Error(r.error.codigo);
      expect(r.valor.noches).toHaveLength(diasEntre(fecha(entrada), fecha(salida)));
      const suma = r.valor.noches.reduce((s, n) => s + n.precio.centavos, 0n);
      expect(r.valor.total.esIgualA(Dinero.deCentavos(suma))).toBe(true);
    }
  });
});
