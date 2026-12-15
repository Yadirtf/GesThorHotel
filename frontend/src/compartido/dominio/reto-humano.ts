/** Formulario donde se resuelve el reto; la API rechaza un token de otra acción. */
export type AccionReto = 'registro' | 'sesion';

export interface EventosReto {
  /** Token de un solo uso para enviar con el formulario. */
  readonly alResolver: (token: string) => void;
  /** El token venció: hay que resolverlo de nuevo (el widget lo repite solo). */
  readonly alPerder: () => void;
  /** El reto no cargó (red, bloqueador) o Cloudflare lo rechazó: la casilla lo explica y ofrece reintentar. */
  readonly alFallar: (falla: FallaReto) => void;
}

/**
 * Por qué falló el reto. `carga`: el script no llegó (red, bloqueador). `rechazo`: cargó, pero el proveedor lo
 * rechazó; `causa` dice a quién le toca: al navegador (extensiones, antirrastreo), al reloj del equipo o a
 * nosotros (configuración del sitio). `codigo` es el del proveedor, para soporte.
 */
export type CausaRechazo = 'navegador' | 'reloj' | 'nuestra';

export type FallaReto =
  | { readonly tipo: 'carga' }
  | { readonly tipo: 'rechazo'; readonly causa: CausaRechazo; readonly codigo: string | undefined };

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
