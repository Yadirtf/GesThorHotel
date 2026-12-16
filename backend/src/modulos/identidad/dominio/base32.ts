/** Base32 sin relleno (RFC 4648 §6) con el alfabeto que se pida. Puro: lo usan el TOTP y los códigos. */
export const ALFABETO_RFC4648 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** Crockford: sin I, L, O ni U, para que nadie confunda 1 con I ni 0 con O al copiar a mano. */
export const ALFABETO_CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function base32(bytes: Uint8Array, alfabeto: string = ALFABETO_RFC4648): string {
  let salida = '';
  let acumulado = 0;
  let bits = 0;
  for (const byte of bytes) {
    acumulado = (acumulado << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      salida += alfabeto[(acumulado >>> bits) & 31];
    }
    acumulado &= (1 << bits) - 1;
  }
  if (bits > 0) salida += alfabeto[(acumulado << (5 - bits)) & 31];
  return salida;
}
