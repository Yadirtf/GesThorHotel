import type { ImagenGris } from '../leer-pdf417';

/** Una mancha oscura: lo que ocupa una letra, o parte de ella. */
export interface Mancha {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
}

const LADO = 1 / 40;
const CONTRASTE = 0.86;

/** 1 donde el punto es más oscuro que lo que lo rodea: así una sombra a medio documento no lo tapa. */
export function binarizar({ puntos, ancho, alto }: ImagenGris): Uint8Array {
  const suma = new Uint32Array((ancho + 1) * (alto + 1));
  for (let y = 0; y < alto; y += 1) {
    let fila = 0;
    for (let x = 0; x < ancho; x += 1) {
      fila += puntos[y * ancho + x] ?? 0;
      suma[(y + 1) * (ancho + 1) + x + 1] = (suma[y * (ancho + 1) + x + 1] ?? 0) + fila;
    }
  }
  const r = Math.max(6, Math.round(ancho * LADO));
  const oscuro = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y += 1) {
    const arriba = Math.max(0, y - r) * (ancho + 1);
    const abajo = Math.min(alto, y + r + 1) * (ancho + 1);
    const filas = (abajo - arriba) / (ancho + 1);
    for (let x = 0; x < ancho; x += 1) {
      const izquierda = Math.max(0, x - r);
      const derecha = Math.min(ancho, x + r + 1);
      const total =
        (suma[abajo + derecha] ?? 0) -
        (suma[abajo + izquierda] ?? 0) -
        (suma[arriba + derecha] ?? 0) +
        (suma[arriba + izquierda] ?? 0);
      const media = total / (filas * (derecha - izquierda));
      if ((puntos[y * ancho + x] ?? 0) < media * CONTRASTE) oscuro[y * ancho + x] = 1;
    }
  }
  return oscuro;
}

/** Las manchas de puntos que se tocan. Borra `oscuro` a medida que las recorre. */
export function manchasDe(oscuro: Uint8Array, ancho: number, alto: number): readonly Mancha[] {
  const manchas: Mancha[] = [];
  const cola: number[] = [];
  for (let inicio = 0; inicio < oscuro.length; inicio += 1) {
    if (!oscuro[inicio]) continue;
    let [x0, x1, y0, y1] = [ancho, 0, alto, 0];
    oscuro[inicio] = 0;
    cola.push(inicio);
    for (let p = cola.pop(); p !== undefined; p = cola.pop()) {
      const x = p % ancho;
      const y = (p - x) / ancho;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (let v = Math.max(0, y - 1); v <= Math.min(alto - 1, y + 1); v += 1) {
        for (let u = Math.max(0, x - 1); u <= Math.min(ancho - 1, x + 1); u += 1) {
          const q = v * ancho + u;
          if (!oscuro[q]) continue;
          oscuro[q] = 0;
          cola.push(q);
        }
      }
    }
    manchas.push({ x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 });
  }
  return manchas;
}
