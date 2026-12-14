import { hex } from './canonico.js';
import { BYTES_MINIMOS_SECRETO } from './constantes.js';

const codificador = new TextEncoder();
const ETIQUETA_DERIVACION = 'gesthor-borde-v1:';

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

/**
 * Llave propia de un Worker, derivada del secreto maestro que solo tiene el núcleo:
 * HMAC-SHA256(maestro, "gesthor-borde-v1:" + servicio) en hex. Cada Worker recibe solo la suya, así que
 * si uno cae no puede firmar como otro. Es la misma derivación que hace `openssl` en el despliegue.
 */
export async function derivarLlaveDeServicio(maestro: string, servicio: string): Promise<string> {
  const clave = await importarClave(maestro, 'sign');
  return hex(
    await crypto.subtle.sign('HMAC', clave, codificador.encode(ETIQUETA_DERIVACION + servicio)),
  );
}
