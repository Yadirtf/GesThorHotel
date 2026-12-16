/** Genera secretos al azar del sistema operativo (ADR-0012). */
export interface GeneradorSecretos {
  /** 256 bits en texto: refresh de sesión y desafío del segundo factor. */
  refresh(): string;
  /** Los 10 códigos de recuperación (#62): 16 caracteres Crockford cada uno, sin guiones. */
  codigosRecuperacion(): string[];
}

export const GENERADOR_SECRETOS = Symbol('GeneradorSecretos');
