/** Códigos de la app del teléfono (RFC 6238, en infraestructura con node:crypto). */
export interface CalculadoraTotp {
  /** 20 bytes al azar: el secreto que la persona escanea (RFC 4226 recomienda 160 bits). */
  secretoNuevo(): Uint8Array;
  /** Si el código es el de ese paso; compara en tiempo constante. */
  coincide(secreto: Uint8Array, paso: number, codigo: string): boolean;
}

/** El secreto cifrado y la huella de la llave con que se cifró. */
export interface SecretoCifrado {
  readonly cifrado: Uint8Array;
  readonly llave: string;
}

/**
 * Cifra el secreto TOTP antes de guardarlo (AES-256-GCM, ADR-0012). Ligado a la cuenta: un secreto copiado a
 * otra cuenta no descifra.
 */
export interface CifradorSecretos {
  cifrar(secreto: Uint8Array, cuentaId: string): SecretoCifrado;
  /** null si la llave ya no existe o el contenido fue alterado. */
  descifrar(secreto: SecretoCifrado, cuentaId: string): Uint8Array | null;
}
