/** Lo que el entorno de ataque entrega a cada prueba (vitest provide/inject). */
export interface Credencial {
  readonly correo: string;
  readonly contrasena: string;
  readonly miembroId: string;
  /** Secreto TOTP en hexadecimal si la cuenta ya conectó su app (dueños y administradores, #62). */
  readonly secretoTotp?: string;
}

export interface HotelSembrado extends Credencial {
  readonly empresaId: string;
  readonly sedeId: string;
  /** Segunda sede del hotel, donde el personal no tiene rol. */
  readonly sedeSinRol: string;
  /** Personal con rol solo en la primera sede (#61). */
  readonly administrador: Credencial;
  readonly recepcion: Credencial;
}

export interface EntornoAtaque {
  /** Siempre http://127.0.0.1:<puerto> de la API que levantó el entorno: nunca otra. */
  readonly api: string;
  /** El único origen que la API acepta (ORIGENES_CORS). */
  readonly origen: string;
  /** Archivo donde se copia todo lo que registra la API (stdout y stderr). */
  readonly registro: string;
  /** Maestro de un solo uso con el que se deriva la llave de cada Worker (ADR-0010). */
  readonly secretoBorde: string;
  readonly hotelA: HotelSembrado;
  readonly hotelB: HotelSembrado;
}

declare module 'vitest' {
  export interface ProvidedContext {
    entorno: EntornoAtaque;
  }
}
