import { BYTES_MINIMOS_SECRETO } from './constantes.js';

const codificador = new TextEncoder();

/** Valida que el secreto tenga entropía suficiente para HMAC-SHA256. */
export function secretoValido(secreto: string): boolean {
  return codificador.encode(secreto).byteLength >= BYTES_MINIMOS_SECRETO;
}

/** Importa el secreto como llave HMAC-SHA256 no extraíble. */
export function importarClave(secreto: string, uso: 'sign' | 'verify'): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    codificador.encode(secreto),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [uso],
  );
}
