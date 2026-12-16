/** Lo que el entorno de ataque entrega a cada prueba (vitest provide/inject). */
export interface HotelSembrado {
  readonly empresaId: string;
  readonly sedeId: string;
  readonly correo: string;
  readonly contrasena: string;
}

export interface EntornoAtaque {
  /** Siempre http://127.0.0.1:<puerto> de la API que levantó el entorno: nunca otra. */
  readonly api: string;
  /** El único origen que la API acepta (ORIGENES_CORS). */
  readonly origen: string;
  readonly hotelA: HotelSembrado;
  readonly hotelB: HotelSembrado;
}

declare module 'vitest' {
  export interface ProvidedContext {
    entorno: EntornoAtaque;
  }
}
