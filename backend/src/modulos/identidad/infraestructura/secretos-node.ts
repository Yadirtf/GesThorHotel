import { randomBytes } from 'node:crypto';
import type { GeneradorSecretos } from '../aplicacion/puertos/secretos';
import { ALFABETO_CROCKFORD, base32 } from '../dominio/base32';
import { CANTIDAD_CODIGOS_RECUPERACION } from '../dominio/segundo-factor';

/** Del generador del sistema operativo. */
export class SecretosNode implements GeneradorSecretos {
  /** 32 bytes en base64url (43 caracteres, sin relleno). */
  refresh(): string {
    return randomBytes(32).toString('base64url');
  }

  /** 10 bytes (80 bits) por código: 16 caracteres Crockford exactos. */
  codigosRecuperacion(): string[] {
    return Array.from({ length: CANTIDAD_CODIGOS_RECUPERACION }, () =>
      base32(randomBytes(10), ALFABETO_CROCKFORD),
    );
  }
}
