import type { Mancha } from './binarizar';

/** Dónde queda el centro del signo número `i`, y cuánto hay de un signo al siguiente. */
export interface Renglon {
  readonly signos: number;
  readonly paso: number;
  readonly centro: (i: number) => { readonly x: number; readonly y: number };
}

interface Punto {
  readonly x: number;
  readonly y: number;
  readonly alto: number;
}

const ALTO_MINIMO = 8;
/** Una franja no pasa de 90 letras. Con miles de manchas la imagen es otra cosa, y recorrerlas tarda segundos. */
const MANCHAS_MAXIMAS = 3000;
/** Tres renglones de 30 (tarjeta) o dos de 44 (pasaporte). */
const LARGOS = [30, 44] as const;
const MITAD_DE_MANCHAS = 0.6;

const mediana = (valores: readonly number[]): number =>
  [...valores].sort((a, b) => a - b)[Math.floor(valores.length / 2)] ?? 0;

/** Las manchas con forma de letra, por su centro y de izquierda a derecha. */
const letras = (manchas: readonly Mancha[], altoImagen: number): Punto[] =>
  manchas
    .filter(
      ({ ancho, alto }) =>
        alto >= ALTO_MINIMO && alto < altoImagen / 5 && ancho < alto * 1.5 && alto < ancho * 12,
    )
    .map(({ x, y, ancho, alto }) => ({ x: x + ancho / 2, y: y + alto / 2, alto }))
    .sort((a, b) => a.x - b.x);

/** La letra que sigue: cerca, a la misma altura y de tamaño parecido. */
function siguiente(
  fila: readonly Punto[],
  todas: readonly Punto[],
  desde: number,
  usadas: ReadonlySet<Punto>,
) {
  const ultima = fila[fila.length - 1];
  if (!ultima) return undefined;
  const alto = mediana(fila.slice(-9).map((p) => p.alto));
  const antes = fila[Math.max(0, fila.length - 8)] ?? ultima;
  const inclinacion = fila.length < 5 ? 0 : (ultima.y - antes.y) / (ultima.x - antes.x);
  for (let k = desde; k < todas.length; k += 1) {
    const p = todas[k];
    const dx = (p?.x ?? Infinity) - ultima.x;
    if (!p || dx >= alto * 3.4) return undefined;
    if (
      dx > alto * 0.45 &&
      Math.abs(p.y - ultima.y - inclinacion * dx) < alto * 0.32 &&
      p.alto > alto * 0.55 &&
      p.alto < alto * 1.6 &&
      !usadas.has(p)
    )
      return { letra: p, desde: k + 1 };
  }
  return undefined;
}

/** Hileras de letras. Una letra partida o pegada a otra solo deja un hueco. */
function hileras(todas: readonly Punto[]): readonly (readonly Punto[])[] {
  const usadas = new Set<Punto>();
  const filas: Punto[][] = [];
  if (todas.length > MANCHAS_MAXIMAS) return [];
  for (const [k, primera] of todas.entries()) {
    if (usadas.has(primera)) continue;
    const fila = [primera];
    let otra = siguiente(fila, todas, k + 1, usadas);
    while (otra) {
      fila.push(otra.letra);
      otra = siguiente(fila, todas, otra.desde, usadas);
    }
    if (fila.length < LARGOS[0] * MITAD_DE_MANCHAS) continue;
    fila.forEach((p) => usadas.add(p));
    filas.push(fila);
  }
  return filas;
}

/** La curva suave `a + b·i + c·i²` que mejor pasa por los puntos: un documento de lado no tiene el paso parejo. */
export function ajustar(is: readonly number[], vs: readonly number[]): (i: number) => number {
  const suma = (f: (i: number, v: number) => number) =>
    is.reduce((total, i, k) => total + f(i, vs[k] ?? 0), 0);
  const s = [0, 1, 2, 3, 4].map((e) => suma((i) => i ** e));
  const [s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0] = s;
  const [t0, t1, t2] = [suma((_, v) => v), suma((i, v) => i * v), suma((i, v) => i * i * v)];
  const [m0, m1, m2] = [s2 * s4 - s3 * s3, s1 * s4 - s2 * s3, s1 * s3 - s2 * s2];
  const det = s0 * m0 - s1 * m1 + s2 * m2;
  const a = (t0 * m0 - s1 * (t1 * s4 - s3 * t2) + s2 * (t1 * s3 - s2 * t2)) / det;
  const b = (s0 * (t1 * s4 - s3 * t2) - t0 * m1 + s2 * (s1 * t2 - t1 * s2)) / det;
  const c = (s0 * (s2 * t2 - t1 * s3) - s1 * (s1 * t2 - t1 * s2) + t0 * m2) / det;
  return (i) => a + b * i + c * i * i;
}

/** Numera las letras de la hilera según el paso, que en OCR-B es el mismo para todas. */
function comoRenglon(fila: readonly Punto[]): Renglon | null {
  const saltos = fila.slice(1).map((p, k) => p.x - (fila[k]?.x ?? 0));
  let paso = mediana(saltos);
  const numeros = [0];
  saltos.forEach((salto, k) => {
    const cuantos = Math.max(1, Math.round(salto / paso));
    numeros.push((numeros[k] ?? 0) + cuantos);
    // Se acomoda de a poco: hacia el lado más lejano las letras se ven más juntas.
    paso += (salto / cuantos - paso) * 0.08;
  });
  const signos = (numeros[numeros.length - 1] ?? 0) + 1;
  if (!LARGOS.some((largo) => largo === signos)) return null;
  const x = ajustar(
    numeros,
    fila.map((p) => p.x),
  );
  const y = ajustar(
    numeros,
    fila.map((p) => p.y),
  );
  return {
    signos,
    paso: (x(signos - 1) - x(0)) / (signos - 1),
    centro: (i) => ({ x: x(i), y: y(i) }),
  };
}

/** Los renglones que miden lo que mide una franja de documento, de arriba abajo. */
export function buscarRenglones(
  manchas: readonly Mancha[],
  altoImagen: number,
): readonly Renglon[] {
  return hileras(letras(manchas, altoImagen))
    .flatMap((fila) => comoRenglon(fila) ?? [])
    .sort((a, b) => a.centro(0).y - b.centro(0).y);
}
