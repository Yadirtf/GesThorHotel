/** `boton`: el navegador la instala con un toque. `iphone`: solo desde su menú de compartir. */
export type ComoInstalar = 'boton' | 'iphone';

/** Lo que el navegador deja hacer para tener la app a la mano (#104). */
export interface Celular {
  /** Deja la app lista para abrirse sin señal. Si no se puede, no pasa nada. */
  readonly prepararSinSenal: () => void;
  /** null si ya está instalada, si no se puede o si la persona dijo «Ahora no». */
  readonly comoInstalar: () => ComoInstalar | null;
  readonly suscribir: (alCambiar: () => void) => () => void;
  readonly instalar: () => Promise<void>;
  /** No se vuelve a ofrecer en este celular durante un mes. */
  readonly ahoraNo: () => void;
}
