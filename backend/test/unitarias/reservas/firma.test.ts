import { createHash } from 'node:crypto';
import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { type Firma, leerFirma, mismaFirma } from '../../../src/modulos/reservas/dominio/firma';
import {
  armarHoja,
  hojaEnOrden,
  TEXTOS_HOJA,
} from '../../../src/modulos/reservas/dominio/hoja-de-llegada';
import { TRAZO } from './firmas-en-memoria';

const leer = (firma: Firma) => {
  const r = leerFirma(firma);
  return r.ok ? 'ok' : r.error.codigo;
};
const linea = (puntos: number, paso = 1) =>
  Array.from({ length: puntos }, (_, i) => [Math.min(i * paso, 1000), 250]).flat();
const trazo = (...trazos: number[][]) => leer({ tipo: 'trazo', trazos });

describe('una firma dibujada', () => {
  it('vale si se ve', () => {
    expect(leer(TRAZO)).toBe('ok');
    // Una X, y el punto de una i aparte.
    expect(trazo([0, 0, 25, 25, 50, 50, 75, 75], [75, 0, 50, 25, 0, 75, 0, 80], [90, 9])).toBe(
      'ok',
    );
  });
  it('un toque por accidente no', () => {
    expect(trazo([5, 5])).toBe('firma.trazo_vacio');
    expect(trazo(linea(7, 100))).toBe('firma.trazo_vacio');
    expect(trazo(linea(8, 7))).toBe('firma.trazo_vacio');
    expect(trazo(linea(8, 8))).toBe('ok');
  });
  it('los topes de puntos y de trazos', () => {
    expect(trazo(linea(1500))).toBe('ok');
    expect(trazo(linea(1501))).toBe('firma.trazo_invalido');
    expect(trazo(...Array.from({ length: 64 }, () => linea(8, 8)))).toBe('ok');
    expect(trazo(...Array.from({ length: 65 }, () => linea(8, 8)))).toBe('firma.trazo_invalido');
  });
  it.each([
    [[[...linea(8, 9), 5]]],
    [[linea(8, 9), []]],
    [[[...linea(8, 9), -1, 0]]],
    [[[...linea(8, 9), 1001, 0]]],
    [[[...linea(8, 9), 0, 501]]],
    [[[...linea(8, 9), 0.5, 0]]],
    [[[...linea(8, 9), Number.NaN, 0]]],
  ])('rechaza lo que no es un dibujo: %j', (trazos) => {
    expect(trazo(...trazos)).toBe('firma.trazo_invalido');
  });
});

describe('un nombre escrito', () => {
  const nombre = (texto: string) => leerFirma({ tipo: 'nombre', nombre: texto });
  it('se guarda limpio', () => {
    expect(nombre('  Ana   Pérez ')).toMatchObject({ ok: true, valor: { nombre: 'Ana Pérez' } });
  });
  it.each(['', ' ', 'A', '12345', 'Ana\u202Ezerep', 'a'.repeat(162)])('rechaza «%s»', (texto) => {
    expect(nombre(texto)).toMatchObject({ error: { codigo: 'firma.nombre_invalido' } });
  });
});

it('la misma firma otra vez, y no otra', () => {
  const escrita = { tipo: 'nombre', nombre: 'Ana' } as const;
  expect(mismaFirma(TRAZO, { ...TRAZO })).toBe(true);
  expect(mismaFirma(TRAZO, { tipo: 'trazo', trazos: TRAZO.trazos.slice(1) })).toBe(false);
  expect(mismaFirma(escrita, { ...escrita })).toBe(true);
  expect(mismaFirma(escrita, TRAZO)).toBe(false);
  expect(mismaFirma(TRAZO, escrita)).toBe(false);
});

describe('la hoja', () => {
  const datos = {
    ...{ sede: 'Centro', huesped: 'Ana $& {habitacion}', habitacion: '$&1' },
    ...{ llegada: '2026-12-22' as Fecha, salida: '2026-12-24' as Fecha },
  };
  // Lo publicado es lo que firmó cada huésped: se agrega otra versión, no se edita esta.
  it('un texto publicado no cambia', () => {
    const huella = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);
    expect(Object.fromEntries(Object.entries(TEXTOS_HOJA).map(([v, t]) => [v, huella(t)])))
      .toMatchInlineSnapshot(`
      {
        "2026-12-25": "d8ae7b31266ffba9",
      }
    `);
  });
  it('lleva los datos tal cual', () => {
    const hoja = armarHoja(datos);
    expect(hoja.texto).toContain('recibí la habitación $&1 y');
    expect(hoja).toMatchObject(datos);
  });
  it('cualquier dato distinto es otra hoja', () => {
    const orden = (d: Partial<typeof datos>) => hojaEnOrden(armarHoja({ ...datos, ...d }));
    const todas = [
      {},
      { sede: 'Playa' },
      { huesped: 'Beto' },
      { habitacion: '2' },
      { llegada: '2026-12-23' as Fecha },
      { salida: '2026-12-25' as Fecha },
    ].map(orden);
    expect(new Set(todas).size).toBe(todas.length);
  });
});
