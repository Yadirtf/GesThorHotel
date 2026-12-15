/** Hash de contraseñas (Argon2id en infraestructura, ADR-0012). */
export interface Hasheador {
  hashear(contrasena: string): Promise<string>;
  /** true si la contraseña corresponde al hash. Nunca lanza por un hash mal formado: responde false. */
  verificar(hash: string, contrasena: string): Promise<boolean>;
  /** Gasta lo mismo que verificar cuando el correo no existe, para que el tiempo no lo delate. */
  compararSinCuenta(contrasena: string): Promise<void>;
}

export const HASHEADOR = Symbol('Hasheador');
