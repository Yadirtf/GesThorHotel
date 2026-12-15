import { randomBytes } from 'node:crypto';
import type { GeneradorSecretos } from '../aplicacion/puertos/secretos';

/** 32 bytes del generador del sistema operativo, en base64url (43 caracteres, sin relleno). */
export class SecretosNode implements GeneradorSecretos {
  refresh(): string {
    return randomBytes(32).toString('base64url');
  }
}
