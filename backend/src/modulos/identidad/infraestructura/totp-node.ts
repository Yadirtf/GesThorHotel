import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { CalculadoraTotp } from '../aplicacion/puertos/totp';
import { CIFRAS_CODIGO } from '../dominio/segundo-factor';

const MODULO = 10 ** CIFRAS_CODIGO;

/** HOTP (RFC 4226) sobre el paso de tiempo (RFC 6238) con HMAC-SHA-1, sin librerías de terceros. */
export function codigoTotp(secreto: Uint8Array, paso: number): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const hmac = createHmac('sha1', secreto).update(contador).digest();
  const desfase = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const numero = hmac.readUInt32BE(desfase) & 0x7fffffff;
  return String(numero % MODULO).padStart(CIFRAS_CODIGO, '0');
}

export class TotpNode implements CalculadoraTotp {
  secretoNuevo(): Uint8Array {
    return randomBytes(20);
  }

  coincide(secreto: Uint8Array, paso: number, codigo: string): boolean {
    const esperado = Buffer.from(codigoTotp(secreto, paso));
    const dado = Buffer.from(codigo);
    return dado.length === esperado.length && timingSafeEqual(dado, esperado);
  }
}
