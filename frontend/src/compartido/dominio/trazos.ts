/** El recuadro donde se firma, igual en todos los equipos. */
export const ANCHO_FIRMA = 1000;
export const ALTO_FIRMA = 500;
/** Los mismos límites que aplica la API. */
export const MAXIMO_TRAZOS = 64;
export const MAXIMO_PUNTOS = 1500;
const MINIMO_PUNTOS = 8;
const MINIMO_TAMANO = 50;
/** Más cerca que esto no se nota en el dibujo. */
const SEPARACION = 3;

/** Un dibujo: cada trazo es x, y, x, y… Solo la forma, sin tiempos ni presión (ADR-0032). */
export type Trazo = readonly number[];
export type Trazos = readonly Trazo[];

export interface Punto {
  readonly x: number;
  readonly y: number;
}

const entre = (posicion: number, maximo: number): number =>
  Math.min(maximo, Math.max(0, Math.round(posicion)));

/** De la pantalla al recuadro. Lo que se sale queda en el borde. */
export const alRecuadro = (
  punto: Punto,
  zona: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  },
): Punto => ({
  x: entre(((punto.x - zona.left) / (zona.width || 1)) * ANCHO_FIRMA, ANCHO_FIRMA),
  y: entre(((punto.y - zona.top) / (zona.height || 1)) * ALTO_FIRMA, ALTO_FIRMA),
});

export const caben = (trazos: Trazos): boolean => trazos.length < MAXIMO_TRAZOS;

const puntosDe = (trazos: Trazos): number => trazos.reduce((n, t) => n + t.length / 2, 0);

/** La mitad de los puntos, sin perder dónde empieza y dónde termina. */
const adelgazar = (trazo: Trazo): Trazo =>
  trazo.filter((_, i) => {
    const punto = Math.floor(i / 2);
    return punto % 2 === 0 || punto === trazo.length / 2 - 1;
  });

export const empezarTrazo = (trazos: Trazos, { x, y }: Punto): Trazos =>
  caben(trazos) ? ceder([...trazos, [x, y]]) : trazos;

/** Sigue el último trazo. Si ya son demasiados puntos se quitan intermedios: nunca se corta la firma a la mitad. */
export function seguirTrazo(trazos: Trazos, { x, y }: Punto): Trazos {
  const ultimo = trazos.at(-1);
  if (!ultimo) return trazos;
  const [antesX = x, antesY = y] = ultimo.slice(-2);
  if (Math.hypot(x - antesX, y - antesY) < SEPARACION) return trazos;
  return ceder([...trazos.slice(0, -1), [...ultimo, x, y]]);
}

const ceder = (trazos: Trazos): Trazos =>
  puntosDe(trazos) > MAXIMO_PUNTOS ? trazos.map(adelgazar) : trazos;

/** Menos que esto es un toque por accidente. */
export function seVeFirma(trazos: Trazos): boolean {
  const todos = trazos.flat();
  const extension = (resto: number) => {
    const valores = todos.filter((_, i) => i % 2 === resto);
    return Math.max(...valores) - Math.min(...valores);
  };
  return puntosDe(trazos) >= MINIMO_PUNTOS && Math.max(extension(0), extension(1)) >= MINIMO_TAMANO;
}

/** Un trazo como lo dibuja un `<path>`. Un solo punto también se ve: es el de una «i». */
export const comoCamino = (trazo: Trazo): string =>
  trazo.length === 2 ? `M${trazo.join(' ')}h0` : `M${trazo.join(' ')}`;
