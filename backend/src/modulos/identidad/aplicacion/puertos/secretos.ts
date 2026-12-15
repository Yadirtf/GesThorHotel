/** Genera los refresh: 256 bits aleatorios en texto (ADR-0012). */
export interface GeneradorSecretos {
  refresh(): string;
}

export const GENERADOR_SECRETOS = Symbol('GeneradorSecretos');
