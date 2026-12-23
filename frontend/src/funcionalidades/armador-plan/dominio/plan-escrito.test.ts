import { CATALOGO_VIGENTE as CATALOGO, MAXIMO_SEDES } from '@gesthor/catalogo';
import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { escribirPlanEnUrl, leerPlanDeUrl } from './plan-en-url';
import {
  agregarSede,
  cambiarModulo,
  cotizarEscrito,
  leerHabitaciones,
  PLAN_VACIO,
  quitarSede,
} from './plan-escrito';

const FACTURA = 'facturacion-electronica';
const leer = (texto: string) => leerPlanDeUrl(CATALOGO, texto);

describe('el precio del plan', () => {
  it.each([
    ['10', 99_000n, 18_810n, 117_810n],
    ['16', 99_000n, 18_810n, 117_810n],
    ['17', 102_000n, 19_380n, 121_380n],
    [`20:${FACTURA}`, 159_000n, 30_210n, 189_210n],
    [`20:${FACTURA},8`, 258_000n, 49_020n, 307_020n],
  ])('%s', (plan, subtotal, iva, total) => {
    const pesos = (n: bigint) => Dinero.dePesos(n);
    expect(cotizarEscrito(CATALOGO, leer(plan))).toMatchObject({
      subtotal: pesos(subtotal),
      iva: pesos(iva),
      total: pesos(total),
    });
  });

  it('sin todas las habitaciones no da un total a medias', () => {
    expect(cotizarEscrito(CATALOGO, PLAN_VACIO)).toEqual({ faltan: [1] });
    expect(cotizarEscrito(CATALOGO, leer('20,,8,'))).toEqual({ faltan: [2, 4] });
  });

  it.each(['', '0', '5001', '-1', '1.5', '1e3', 'x', ' 20'])('«%s» no son habitaciones', (t) => {
    expect(leerHabitaciones(t)).toBeNull();
  });
});

describe('las sedes y sus módulos', () => {
  it('la sede nueva trae lo que ya tienen todas', () => {
    const todas = agregarSede(leer(`20:${FACTURA}`));
    expect(todas.map((s) => s.modulos)).toEqual([[FACTURA], [FACTURA]]);
    expect(agregarSede(leer(`20:${FACTURA},8`))[2]?.modulos).toEqual([]);
  });

  it('un módulo se pone en todas o en una', () => {
    const plan = leer('20,8');
    const [, segunda] = plan;
    const en = (cambio: object) =>
      cambiarModulo(CATALOGO, plan, { codigo: FACTURA, puesto: true, ...cambio });
    expect(escribirPlanEnUrl(en({}))).toBe(`20:${FACTURA},8:${FACTURA}`);
    const una = en({ clave: segunda?.clave });
    expect(escribirPlanEnUrl(una)).toBe(`20,8:${FACTURA}`);
    const sin = cambiarModulo(CATALOGO, una, { codigo: FACTURA, puesto: false });
    expect(escribirPlanEnUrl(sin)).toBe('20,8');
  });

  it('siempre queda una, y no pasan del máximo', () => {
    expect(quitarSede(PLAN_VACIO, 0)).toBe(PLAN_VACIO);
    const llenas = leer(Array.from({ length: MAXIMO_SEDES + 50 }, () => '1').join(','));
    expect(llenas).toHaveLength(MAXIMO_SEDES);
    expect(agregarSede(llenas)).toBe(llenas);
  });
});

describe('el plan en la dirección', () => {
  it.each(['20', `20:${FACTURA},8`, ',8'])('«%s» va y vuelve igual', (texto) => {
    expect(escribirPlanEnUrl(leer(texto))).toBe(texto);
  });

  it('vacío no ensucia la dirección', () => {
    expect(escribirPlanEnUrl(PLAN_VACIO)).toBeUndefined();
    expect(leerPlanDeUrl(CATALOGO, undefined)).toEqual(PLAN_VACIO);
  });

  it.each([
    ['20:nucleo.inventado.lavanderia', '20'],
    ['99999,<script>:x', ','],
    [`20:${FACTURA}.${FACTURA}:mas`, `20:${FACTURA}`],
    ['__proto__:constructor', undefined],
  ])('de «%s» queda lo que se vende', (texto, queda) => {
    expect(escribirPlanEnUrl(leer(texto))).toBe(queda);
  });
});
