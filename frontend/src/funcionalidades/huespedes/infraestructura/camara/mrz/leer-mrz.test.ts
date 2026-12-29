import { describe, expect, it } from 'vitest';

import { crearLectorDocumentos } from '../lector-documentos';
import type { ImagenGris } from '../leer-pdf417';
import { leerMrz } from './leer-mrz';
import { tintaDe } from './letras-de-prueba';

const CEDULA = [
  'ICCOL0041720141<<<<<<<<<<<<<<<',
  '8804123F3308143COL1098764321<5',
  'PENARANDA<GOMEZ<<MARIA<DE<LOS<',
];
const PASAPORTE = [
  'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<',
  'L898902C36UTO7408122F1204159ZE184226B<<<<<10',
];
const ANCHO = 1200;
const ALTO = 450;

/** Los renglones impresos, girados y con sombra de un lado, como los vería la cámara. */
function imprimir(
  renglones: readonly string[],
  { grados = 0, papel = 210, tinta = 50, sombra = 0 } = {},
): ImagenGris {
  const paso = (ANCHO * 0.88) / (renglones[0]?.length ?? 1);
  const giro = (grados * Math.PI) / 180;
  const puntos = new Uint8ClampedArray(ANCHO * ALTO);
  for (let y = 0; y < ALTO; y += 1) {
    for (let x = 0; x < ANCHO; x += 1) {
      const [dx, dy] = [x - ANCHO / 2, y - ALTO / 2];
      const a = (dx * Math.cos(giro) + dy * Math.sin(giro) + ANCHO * 0.44) / paso;
      const b = (dy * Math.cos(giro) - dx * Math.sin(giro)) / paso / 2.5 + renglones.length / 2;
      const signo = renglones[Math.floor(b)]?.[Math.floor(a)];
      const v = ((b - Math.floor(b)) * 2.5) / 1.25;
      const negro = signo !== undefined && v < 1 && tintaDe(signo, a - Math.floor(a), v) === 1;
      puntos[y * ANCHO + x] = (negro ? tinta : papel) * (1 - (sombra * x) / ANCHO);
    }
  }
  return { puntos, ancho: ANCHO, alto: ALTO };
}

describe('leer la franja de un documento', () => {
  it.each([
    ['la cédula digital', CEDULA],
    ['el pasaporte', PASAPORTE],
  ])('lee %s derecho, torcido y con sombra', (_cual, franja) => {
    const texto = franja.join('\n');
    expect(leerMrz(imprimir(franja))).toBe(texto);
    expect(leerMrz(imprimir(franja, { grados: 4 }))).toBe(texto);
    expect(leerMrz(imprimir(franja, { grados: -4 }))).toBe(texto);
    expect(leerMrz(imprimir(franja, { sombra: 0.6, papel: 180, tinta: 80 }))).toBe(texto);
  });

  it('no entrega lo que no cuadra ni lo que está incompleto', () => {
    const otra = CEDULA.map((linea) => linea.replace('1098764321', '1098764327'));
    expect(leerMrz(imprimir(otra))).toBeNull();
    expect(leerMrz(imprimir(CEDULA.slice(0, 2)))).toBeNull();
    expect(leerMrz(imprimir(CEDULA.map((linea) => linea.slice(3))))).toBeNull();
    expect(leerMrz(imprimir([]))).toBeNull();
  });

  it('no adivina un signo medio tapado que el dígito de control no distingue', () => {
    // Una G vale igual que un 6: sin la parte de abajo se parecen a otros.
    const imagen = imprimir(PASAPORTE);
    const texto = PASAPORTE.join('\n');
    const paso = (ANCHO * 0.88) / 44;
    for (let lugar = 0; lugar < 9; lugar += 1) {
      for (const parte of [0.25, 0.5, 0.75]) {
        const puntos = imagen.puntos.slice();
        const x0 = Math.round(ANCHO * 0.06 + lugar * paso);
        for (let y = ALTO / 2; y < ALTO / 2 + paso * 1.25 * parte; y += 1) {
          puntos.fill(210, Math.floor(y) * ANCHO + x0, Math.floor(y) * ANCHO + x0 + paso);
        }
        expect([texto, null]).toContain(leerMrz({ ...imagen, puntos }));
      }
    }
  });

  it('una imagen llena de rayas no la demora', () => {
    const puntos = new Uint8ClampedArray(ANCHO * ALTO).fill(210);
    for (let y = 0; y < ALTO; y += 1) {
      for (let x = 0; x < ANCHO; x += 4) if (y % 10 < 8) puntos[y * ANCHO + x] = 20;
    }
    const antes = performance.now();
    expect(leerMrz({ puntos, ancho: ANCHO, alto: ALTO })).toBeNull();
    expect(performance.now() - antes).toBeLessThan(3000);
  });

  it('una imagen de ruido no la hace fallar ni demorarse', () => {
    let n = 7;
    const ruido = Uint8ClampedArray.from({ length: ANCHO * ALTO }, () => {
      n = (n * 16807) % 2147483647;
      return n % 256;
    });
    const antes = performance.now();
    expect(leerMrz({ puntos: ruido, ancho: ANCHO, alto: ALTO })).toBeNull();
    expect(performance.now() - antes).toBeLessThan(3000);
  });

  it('se entrega cuando dos imágenes dicen lo mismo', () => {
    const leer = crearLectorDocumentos();
    const otroNombre = CEDULA.map((linea) => linea.replace('MARIA', 'MARTA'));
    expect(leer(imprimir(CEDULA))).toBeNull();
    expect(leer(imprimir(otroNombre))).toBeNull();
    expect(leer(imprimir(CEDULA))).toBeNull();
    expect(leer(imprimir([]))).toBeNull();
    expect(leer(imprimir(CEDULA))).toBe(CEDULA.join('\n'));
  });
});
