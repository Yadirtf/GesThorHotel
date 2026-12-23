import { Dinero, type Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { textoFalloCambio, textoSinDeshacer, textoTotal } from './textos-cambio';

const f = (texto: string) => texto as Fecha;
const HOY = f('2026-12-23');
const FECHAS = { conFechas: true, empezada: false };
const SOLO_HABITACION = { conFechas: false, empezada: false };

describe('lo que se le dice al huésped', () => {
  const pesos = (n: bigint) => Dinero.dePesos(n);
  const base = {
    otroTipo: false,
    gratisHasta: null,
    cancelarCuesta: false,
    agregadas: 0,
    quitadas: 0,
  };

  it('el total de antes y el de ahora, y por qué', () => {
    const c = { ...base, totalAntes: pesos(360_000n), total: pesos(560_000n), agregadas: 1 };
    const { titulo, detalle } = textoTotal(c, FECHAS, HOY);
    expect(titulo.replace(/\s/g, ' ')).toBe('El total pasa de $ 360.000 a $ 560.000');
    expect(detalle).toBe('1 noche más, a la tarifa de hoy. Las que ya tenía conservan su precio.');
  });

  it('si solo cambia de habitación, que sigue igual aunque sea de otro tipo', () => {
    const c = { ...base, totalAntes: pesos(1n), total: pesos(1n), otroTipo: true };
    expect(textoTotal(c, SOLO_HABITACION, HOY)).toMatchObject({
      titulo: expect.stringContaining('sigue igual') as string,
      detalle: 'La habitación es de otro tipo: el precio no cambia por eso.',
    });
  });

  it('hasta cuándo cancela gratis, solo si cambian las fechas', () => {
    const c = { ...base, totalAntes: pesos(1n), total: pesos(1n) };
    const con = (fecha: string) => ({ ...c, gratisHasta: { fecha: f(fecha), hora: '15:00' } });
    expect(textoTotal(con('2026-12-25'), FECHAS, HOY).detalle).toMatch(
      /hasta las 3:00 p\. m\. del/,
    );
    expect(textoTotal(con('2026-12-25'), SOLO_HABITACION, HOY).detalle).toBe('');
  });

  it('si con esas fechas cancelar ya cuesta, y que después no se puede volver atrás', () => {
    const c = { ...base, totalAntes: pesos(1n), total: pesos(1n), cancelarCuesta: true };
    const despues = 'Después no se le podrán quitar noches.';
    expect(textoTotal(c, FECHAS, HOY).detalle).toBe(
      `Con estas fechas, cancelar ya cuesta. ${despues}`,
    );
    expect(textoTotal(c, { ...FECHAS, empezada: true }, HOY).detalle).toBe(despues);
    expect(textoTotal(c, SOLO_HABITACION, HOY).detalle).toBe('');
  });
});

it('si no se puede deshacer dice dónde quedó, y si no se sabe no lo asegura', () => {
  expect(textoSinDeshacer('ocupada', '104', '304')).toEqual({
    titulo: 'La 104 ya está ocupada',
    detalle: 'No se puede volver: sigue en la 304.',
  });
  expect(textoSinDeshacer('sin-conexion', '104', '304').titulo).toBe('No sabemos si se deshizo');
  expect(textoSinDeshacer('cambio-entretanto', '104', '304').detalle).toMatch(
    /Mira en el calendario/,
  );
  expect(textoSinDeshacer('sede-inactiva', '104', '304').titulo).toBe(
    'No se puede volver a la 104',
  );
});

it('en una que ya empezó no ofrece otra habitación', () => {
  expect(textoFalloCambio('ocupada', true).detalle).toMatch(/salida más temprana/);
  expect(textoFalloCambio('ocupada').detalle).toMatch(/otra habitación/);
});
