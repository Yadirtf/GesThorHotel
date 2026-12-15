/** Formulario donde se resuelve el reto; la API rechaza un token de otra acción. */
export type AccionReto = 'registro' | 'sesion';

export interface EventosReto {
  /** Token de un solo uso para enviar con el formulario. */
  readonly alResolver: (token: string) => void;
  /** El token venció: hay que resolverlo de nuevo (el widget lo repite solo). */
  readonly alPerder: () => void;
  /** El reto no cargó (red, bloqueador) o falló: la casilla ofrece reintentar. */
  readonly alFallar: () => void;
}

export interface OpcionesMontaje {
  readonly accion: AccionReto;
  /** El tema elegido en la app, no el del sistema: la casilla no debe encandilar en el turno de noche. */
  readonly tema: 'claro' | 'oscuro';
}

/**
 * Verificación humana (Cloudflare Turnstile en infraestructura, #153). `montar` pinta el reto dentro del
 * contenedor y devuelve cómo quitarlo. Recibe un elemento del DOM: es el único puerto compartido del frontend y
 * vive aquí porque compartido/ no tiene capa de aplicación (ADR-0006).
 */
export interface RetoHumano {
  montar(contenedor: HTMLElement, opciones: OpcionesMontaje, eventos: EventosReto): () => void;
}
