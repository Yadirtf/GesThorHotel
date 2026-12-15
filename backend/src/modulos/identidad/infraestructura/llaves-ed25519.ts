import { createHash, createPrivateKey, createPublicKey, type KeyObject } from 'node:crypto';

/** Encabezado PKCS#8 de una llave privada Ed25519 (RFC 8410): le sigue la semilla de 32 bytes. */
const PREFIJO_PKCS8 = Buffer.from('302e020100300506032b657004220420', 'hex');

export interface LlaveFirma {
  readonly kid: string;
  readonly privada: KeyObject;
  readonly publica: KeyObject;
}

/**
 * Llave Ed25519 a partir de su semilla en hexadecimal (64 caracteres, CLAVE_SESION). El `kid` es un trozo del
 * SHA-256 de la llave pública: identifica la llave sin revelarla y permite rotarla con CLAVE_SESION_ANTERIOR.
 */
export function llaveDeSemilla(semillaHex: string): LlaveFirma {
  const privada = createPrivateKey({
    key: Buffer.concat([PREFIJO_PKCS8, Buffer.from(semillaHex, 'hex')]),
    format: 'der',
    type: 'pkcs8',
  });
  const publica = createPublicKey(privada);
  const der = publica.export({ format: 'der', type: 'spki' });
  return { kid: createHash('sha256').update(der).digest('hex').slice(0, 16), privada, publica };
}
