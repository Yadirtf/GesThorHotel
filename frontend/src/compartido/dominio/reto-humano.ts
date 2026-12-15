/** Formulario donde se resuelve el reto; la API rechaza un token de otra acción. */
export type AccionReto = 'registro' | 'sesion';

export interface EventosReto {
  /** Token de un solo uso para enviar con el formulario. */
  readonly alResolver: (token: string) => void;
  /** El token venció o el reto falló: hay que resolverlo de nuevo. */
  readonly alPerder: () => void;
}

/**
 * Verificación humana (Cloudflare Turnstile en infraestructura, #153). `montar` pinta el reto dentro del
 * contenedor y devuelve cómo quitarlo.
 */
export interface RetoHumano {
  montar(contenedor: HTMLElement, accion: AccionReto, eventos: EventosReto): () => void;
}
