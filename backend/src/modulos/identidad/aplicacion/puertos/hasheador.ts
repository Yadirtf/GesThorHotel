/** Hash de contraseñas (Argon2id en infraestructura, ADR-0012). */
export interface Hasheador {
  hashear(contrasena: string): Promise<string>;
}

export const HASHEADOR = Symbol('Hasheador');
