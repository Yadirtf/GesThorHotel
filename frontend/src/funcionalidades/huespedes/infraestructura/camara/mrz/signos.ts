import type { ImagenGris } from '../leer-pdf417';
import { ESCALAS, PESOS } from './pesos';
import type { Renglon } from './renglones';

const ANCHO = 16;
const ALTO = 20;
const ENTRADAS = ANCHO * ALTO;
const OCULTAS = 48;
export const SIGNOS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<';
/** De un signo se mira lo que mide el paso, y un cuarto más de alto. */
const ALTURA = 1.25;
const MUESTRAS = 3;

/** Qué tan seguro es cada signo de `SIGNOS`, de 0 a 1. */
export type Puntajes = Float32Array;

const { entrada, sesgoOcultas, salida, sesgoSalida } = descomprimir();

function descomprimir() {
  const bytes = Int8Array.from(atob(PESOS), (letra) => letra.charCodeAt(0));
  let desde = 0;
  const [parteA, parteB, parteC, parteD] = ESCALAS;
  const tomar = (cuantos: number, escala: number) => {
    const parte = Float32Array.from(bytes.subarray(desde, desde + cuantos), (n) => n * escala);
    desde += cuantos;
    return parte;
  };
  return {
    entrada: tomar(ENTRADAS * OCULTAS, parteA),
    sesgoOcultas: tomar(OCULTAS, parteB),
    salida: tomar(OCULTAS * SIGNOS.length, parteC),
    sesgoSalida: tomar(SIGNOS.length, parteD),
  };
}

/** El signo enderezado en 16×20 puntos: 0 es el papel y 1 la tinta. */
export function recortarSigno(imagen: ImagenGris, renglon: Renglon, i: number): Float32Array {
  const { puntos, ancho, alto } = imagen;
  const { x, y } = renglon.centro(i);
  const [antes, despues] = [renglon.centro(i - 0.5), renglon.centro(i + 0.5)];
  // A lo largo del renglón y, perpendicular, a lo alto.
  const [ux, uy] = [despues.x - antes.x, despues.y - antes.y];
  const recorte = new Float32Array(ENTRADAS);
  const [w, h] = [ANCHO * MUESTRAS, ALTO * MUESTRAS];
  for (let v = 0; v < h; v += 1) {
    const b = ((v + 0.5) / h - 0.5) * ALTURA;
    for (let u = 0; u < w; u += 1) {
      const a = (u + 0.5) / w - 0.5;
      const px = Math.min(ancho - 1, Math.max(0, Math.round(x + a * ux - b * uy)));
      const py = Math.min(alto - 1, Math.max(0, Math.round(y + a * uy + b * ux)));
      const k = Math.floor(v / MUESTRAS) * ANCHO + Math.floor(u / MUESTRAS);
      recorte[k] = (recorte[k] ?? 0) + (puntos[py * ancho + px] ?? 0);
    }
  }
  const orden = recorte.slice().sort();
  const [papel, tinta] = [orden[272] ?? 0, orden[6] ?? 0];
  const rango = Math.max(papel - tinta, 1);
  return recorte.map((n) => Math.min(1, Math.max(0, (papel - n) / rango)));
}

/** La red: una capa intermedia y una probabilidad por signo. */
export function reconocer(recorte: Float32Array): Puntajes {
  const ocultas = sesgoOcultas.slice();
  for (let i = 0; i < ENTRADAS; i += 1) {
    const valor = (recorte[i] ?? 0) - 0.3;
    for (let j = 0; j < OCULTAS; j += 1) {
      ocultas[j] = (ocultas[j] ?? 0) + valor * (entrada[i * OCULTAS + j] ?? 0);
    }
  }
  const puntajes = sesgoSalida.map((sesgo, k) =>
    ocultas.reduce(
      (total, n, j) => (n > 0 ? total + n * (salida[j * SIGNOS.length + k] ?? 0) : total),
      sesgo,
    ),
  );
  const mayor = Math.max(...puntajes);
  const exponentes = puntajes.map((n) => Math.exp(n - mayor));
  const suma = exponentes.reduce((a, b) => a + b, 0);
  return exponentes.map((n) => n / suma);
}
