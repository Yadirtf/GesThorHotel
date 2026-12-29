import { describe, expect, it } from 'vitest';

import { leerDocumentoDe } from '../../dominio/documento-leido';
import { ANCHO_CODIGO, FILAS_CEDULA } from './datos-codigo';
import { type ImagenGris, leerPdf417 } from './leer-pdf417';

const PUNTO = 3;
const ALTO_FILA = 9;
const MARGEN = 40;

const enBinario = (fila: string) =>
  Array.from(fila)
    .reduce((n, cifra) => n * 36n + BigInt(parseInt(cifra, 36)), 0n)
    .toString(2);

/** El código impreso sobre blanco, como lo vería la cámara. */
function imprimir(filas: readonly string[]): ImagenGris {
  const ancho = ANCHO_CODIGO * PUNTO + MARGEN * 2;
  const alto = filas.length * ALTO_FILA + MARGEN * 2;
  const puntos = new Uint8ClampedArray(ancho * alto).fill(255);
  filas.map(enBinario).forEach((barras, f) => {
    for (let y = 0; y < ALTO_FILA; y += 1) {
      for (let x = 0; x < ANCHO_CODIGO * PUNTO; x += 1) {
        const negro = barras[Math.floor(x / PUNTO)] === '1';
        if (negro) puntos[(MARGEN + f * ALTO_FILA + y) * ancho + MARGEN + x] = 0;
      }
    }
  });
  return { puntos, ancho, alto };
}

describe('leer el código PDF417', () => {
  it('saca de la imagen el número y el nombre, con tildes y eñes', () => {
    const codigo = leerPdf417(imprimir(FILAS_CEDULA));
    expect(codigo).toHaveLength(531);
    expect(leerDocumentoDe(codigo ?? '')).toMatchObject({
      numero: '52876345',
      nombres: 'María de los Ángeles',
      apellidos: 'Peñaranda Gómez',
    });
  });

  it('sin código en la imagen no lee nada ni falla', () => {
    expect(leerPdf417(imprimir([]))).toBeNull();
    const { puntos, ancho, alto } = imprimir(FILAS_CEDULA);
    expect(leerPdf417({ puntos: puntos.fill(120), ancho, alto })).toBeNull();
  });
});
