import type { ImagenGris } from './leer-pdf417';

/** El recuadro donde se ve el video mide 4:3; el código se busca en la franja del centro, donde está el marco. */
const RECUADRO = 4 / 3;
const FRANJA = 1 / 2;
const ANCHO_MAXIMO = 1600;

export interface Franja {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
}

/** Qué parte de la imagen de la cámara queda detrás del marco. */
export function franjaDe(anchoVideo: number, altoVideo: number): Franja {
  const ancho = Math.min(anchoVideo, altoVideo * RECUADRO);
  const alto = Math.min(altoVideo, ancho * FRANJA);
  return { x: (anchoVideo - ancho) / 2, y: (altoVideo - alto) / 2, ancho, alto };
}

/** De color a gris, con el peso con que el ojo ve cada color. */
export function aGris(color: Uint8ClampedArray): Uint8ClampedArray {
  const gris = new Uint8ClampedArray(color.length / 4);
  for (let i = 0, j = 0; i < gris.length; i += 1, j += 4) {
    gris[i] = ((color[j] ?? 0) * 77 + (color[j + 1] ?? 0) * 150 + (color[j + 2] ?? 0) * 29) >> 8;
  }
  return gris;
}

/** Lo que se ve ahora en el marco, enderezado `giro` grados. null si la cámara aún no muestra nada. */
export function tomarFranja(
  video: HTMLVideoElement,
  lienzo: CanvasRenderingContext2D,
  giro: number,
): ImagenGris | null {
  if (video.videoWidth === 0) return null;
  const { x, y, ancho, alto } = franjaDe(video.videoWidth, video.videoHeight);
  const escala = Math.min(1, ANCHO_MAXIMO / ancho);
  const [w, h] = [Math.floor(ancho * escala), Math.floor(alto * escala)];
  const { canvas } = lienzo;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  lienzo.setTransform(1, 0, 0, 1, w / 2, h / 2);
  lienzo.rotate((giro * Math.PI) / 180);
  lienzo.drawImage(video, x, y, ancho, alto, -w / 2, -h / 2, w, h);
  return { puntos: aGris(lienzo.getImageData(0, 0, w, h).data), ancho: w, alto: h };
}
