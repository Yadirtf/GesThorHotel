/**
 * Puertos de la firma de los Workers de borde (ADR-0010). La implementación vive en
 * infraestructura/borde/ y la verificación en presentacion/seguridad/.
 */

/**
 * Secretos maestros: de cada uno se deriva la llave de cada Worker. El vigente primero y, durante una
 * rotación, el anterior. Nunca salen del núcleo; los Workers solo reciben su llave derivada.
 */
export interface SecretosBorde {
  readonly vigentes: readonly string[];
}

/** Recuerda los nonces de firmas válidas hasta que vencen; false si el nonce ya se usó. */
export interface RegistroNoncesBorde {
  registrarSiNuevo(nonce: string, venceEn: number, ahora: number): Promise<boolean>;
}

export const SECRETOS_BORDE = Symbol('SecretosBorde');
export const NONCES_BORDE = Symbol('RegistroNoncesBorde');
