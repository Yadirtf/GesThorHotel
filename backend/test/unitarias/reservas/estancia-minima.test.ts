import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { quien, sedeEnMemoria, uuid } from './reservas-en-memoria';

const [LLENA_DESDE, LLENA_HASTA] = ['2027-01-10', '2027-01-15'] as const;
type Sede = ReturnType<typeof sedeEnMemoria>;
/** Temporada solo con mínimo: del 10 al 15 de enero, tres noches. */
const conMinimo = (desde: string = LLENA_DESDE, hasta: string = LLENA_HASTA, ahora?: string) => {
  const sede = sedeEnMemoria(undefined, ahora);
  sede.tarifas.temporadas.push({
    temporadaId: uuid(50),
    nombre: 'Reyes',
    desde: desde as Fecha,
    hasta: hasta as Fecha,
    estanciaMinima: 3,
    precios: [],
  });
  return sede;
};
const cotizar = async (sede: Sede, entrada: string, salida: string) => {
  const r = await sede.cotizar.ejecutar(quien, {
    fechas: { entrada, salida },
    personas: 2,
    companiaId: null,
  });
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
const pedido = (entrada: string, salida: string, totalVisto: string, n = 1000) => ({
  reservaId: uuid(n),
  tipoId: uuid(1),
  entrada,
  salida,
  personas: 2,
  huespedId: null,
  planId: null,
  companiaId: null,
  habitacionId: null,
  totalVisto,
});

/** Estancia mínima al cotizar y al vender (#79). */
describe('estancia mínima', () => {
  it('manda la noche de entrada y cuentan también las noches de fuera de la temporada', async () => {
    const sede = conMinimo();
    for (const [entrada, salida, esperado] of [
      ['2027-01-10', '2027-01-12', 3],
      ['2027-01-10', '2027-01-13', null],
      ['2027-01-15', '2027-01-17', 3],
      ['2027-01-15', '2027-01-18', null],
      // Entra la noche anterior y pasa por la temporada: no se le exige.
      ['2027-01-09', '2027-01-11', null],
      ['2027-01-16', '2027-01-17', null],
    ] as const) {
      const { estanciaMinima } = await cotizar(sede, entrada, salida);
      expect(estanciaMinima, `${entrada} a ${salida}`).toBe(esperado);
    }
  });

  it('no se le exige a quien llega hoy o pasada la medianoche; a quien llega mañana, sí', async () => {
    const sede = conMinimo('2026-12-20', '2026-12-31');
    expect((await cotizar(sede, '2026-12-21', '2026-12-22')).estanciaMinima).toBeNull();
    expect((await cotizar(sede, '2026-12-22', '2026-12-23')).estanciaMinima).toBeNull();
    expect((await cotizar(sede, '2026-12-23', '2026-12-24')).estanciaMinima).toBe(3);
  });

  it('ofrece las mismas noches donde sí se puede entrar, sin pasar por las que piden más', async () => {
    const sede = conMinimo();
    expect((await cotizar(sede, '2027-01-12', '2027-01-14')).otrasFechas).toEqual([
      { entrada: '2027-01-09', salida: '2027-01-11' },
      { entrada: '2027-01-16', salida: '2027-01-18' },
    ]);
    expect((await cotizar(sede, '2027-01-12', '2027-01-15')).otrasFechas).toEqual([]);
  });

  it('no ofrece otras fechas donde falta el precio', async () => {
    const sede = conMinimo();
    const [doble] = sede.tarifas.base;
    sede.tarifas.temporadas[0] = { ...sede.tarifas.temporadas[0]!, precios: [doble!] };
    sede.tarifas.base.length = 0;
    expect(await cotizar(sede, '2027-01-12', '2027-01-14')).toMatchObject({
      estanciaMinima: 3,
      otrasFechas: [],
    });
  });

  it('a quien llega hoy se le vende aunque sean menos noches', async () => {
    const sede = conMinimo('2026-12-20', '2026-12-31');
    const hoy = pedido('2026-12-22', '2026-12-23', '180000.00');
    expect((await sede.crear.ejecutar(quien, hoy)).ok).toBe(true);
    const manana = pedido('2026-12-23', '2026-12-24', '180000.00', 1001);
    expect(await sede.crear.ejecutar(quien, manana)).toMatchObject({
      error: { codigo: 'reserva.estancia_minima' },
    });
  });

  it('no vende menos noches, lo dice antes que el precio y no escribe nada', async () => {
    const sede = conMinimo();
    for (const total of ['360000.00', '1.00']) {
      const r = await sede.crear.ejecutar(quien, pedido('2027-01-10', '2027-01-12', total));
      expect(r).toMatchObject({
        error: {
          codigo: 'reserva.estancia_minima',
          mensaje: 'Quien llega ese día se queda al menos 3 noches',
        },
      });
    }
    expect([sede.reservas, sede.eventos]).toEqual([[], []]);
    const tres = pedido('2027-01-10', '2027-01-13', '540000.00');
    expect((await sede.crear.ejecutar(quien, tres)).ok).toBe(true);
  });

  it('un reintento recibe su reserva aunque entretanto se haya puesto el mínimo', async () => {
    const sede = sedeEnMemoria();
    const p = pedido('2027-01-10', '2027-01-12', '360000.00');
    expect((await sede.crear.ejecutar(quien, p)).ok).toBe(true);
    sede.tarifas.temporadas.push(...conMinimo().tarifas.temporadas);
    expect((await sede.crear.ejecutar(quien, p)).ok).toBe(true);
    expect(sede.reservas).toHaveLength(1);
  });
});
