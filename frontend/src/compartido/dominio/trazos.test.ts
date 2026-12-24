import { describe, expect, it } from 'vitest';

import {
  alRecuadro,
  caben,
  comoCamino,
  empezarTrazo,
  MAXIMO_PUNTOS,
  MAXIMO_TRAZOS,
  seguirTrazo,
  seVeFirma,
  type Trazos,
} from './trazos';

const linea = (n: number, paso = 10): Trazos => {
  let trazos = empezarTrazo([], { x: 0, y: 100 });
  for (let i = 1; i < n; i++) {
    const vuelta = Math.floor((i * paso) / 1000);
    trazos = seguirTrazo(trazos, { x: (i * paso) % 1000, y: (100 + vuelta * 10) % 500 });
  }
  return trazos;
};
const puntos = (t: Trazos) => t.flat().length / 2;

describe('el dibujo de una firma', () => {
  it('lo que se toca pasa al recuadro, y lo que se sale queda en el borde', () => {
    const zona = { left: 20, top: 10, width: 200, height: 100 };
    expect(alRecuadro({ x: 120, y: 60 }, zona)).toEqual({ x: 500, y: 250 });
    expect(alRecuadro({ x: -40, y: 900 }, zona)).toEqual({ x: 0, y: 500 });
  });

  it('no guarda puntos pegados', () => {
    const uno = empezarTrazo([], { x: 100, y: 100 });
    expect(seguirTrazo(uno, { x: 101, y: 101 })).toBe(uno);
    expect(seguirTrazo(uno, { x: 110, y: 100 })).toEqual([[100, 100, 110, 100]]);
    expect(seguirTrazo([], { x: 1, y: 1 })).toEqual([]);
  });

  it('una firma muy larga pierde detalle, no el final', () => {
    const larga = linea(6000);
    expect(puntos(larga)).toBeLessThanOrEqual(MAXIMO_PUNTOS);
    expect(larga[0]?.slice(0, 2)).toEqual([0, 100]);
    expect(larga[0]?.slice(-2)).toEqual([990, (100 + 59 * 10) % 500]);
    expect(larga.flat().every(Number.isInteger)).toBe(true);
  });

  it('con todos los trazos usados no empieza otro', () => {
    const lleno = Array.from({ length: MAXIMO_TRAZOS }, () => [1, 1]);
    expect(caben(lleno)).toBe(false);
    expect(empezarTrazo(lleno, { x: 5, y: 5 })).toBe(lleno);
  });

  it('un toque por accidente no es una firma', () => {
    expect(seVeFirma([])).toBe(false);
    expect(seVeFirma([[5, 5]])).toBe(false);
    expect(seVeFirma(linea(9, 4))).toBe(false);
    expect(seVeFirma(linea(9))).toBe(true);
  });

  it('el punto de una «i» también se dibuja', () => {
    expect(comoCamino([5, 6])).toBe('M5 6h0');
    expect(comoCamino([5, 6, 7, 8])).toBe('M5 6 7 8');
  });
});
