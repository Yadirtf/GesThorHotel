export type Comparar = (hash: string | null, secreto: string) => Promise<boolean>;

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
  /**
   * Toma el cupo y luego corre el trabajo, que compara con `comparar` (con hash null gasta lo mismo y da false). Para
   * contar un intento ya con el cupo en la mano: quien recibe 503 no gastó ninguno.
   */
  conCupo<T>(trabajo: (comparar: Comparar) => Promise<T>): Promise<T>;
  /** Gasta lo mismo que verificar cuando el correo no existe, para que el tiempo no lo delate. */
  compararSinCuenta(contrasena: string): Promise<void>;
}

export const HASHEADOR = Symbol('Hasheador');
