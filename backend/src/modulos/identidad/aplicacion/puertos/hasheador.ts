/**
 * Hash de contraseñas (Argon2id en infraestructura, ADR-0012). Los cálculos tienen cupo por instancia (#153):
 * sin cupo, `hashear`, `verificar` y `compararSinCuenta` lanzan ServicioSaturado (503 reintentable).
 */
export interface Hasheador {
  /** true si ahora mismo no hay cupo: quien llama responde 503 antes de contar nada. */
  saturado(): boolean;
  hashear(contrasena: string): Promise<string>;
  /** true si la contraseña corresponde al hash. Nunca lanza por un hash mal formado: responde false. */
  verificar(hash: string, contrasena: string): Promise<boolean>;
  /** Gasta lo mismo que verificar cuando el correo no existe, para que el tiempo no lo delate. */
  compararSinCuenta(contrasena: string): Promise<void>;
}

export const HASHEADOR = Symbol('Hasheador');
