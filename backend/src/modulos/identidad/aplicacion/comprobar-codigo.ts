import { pasoDe, pasosCandidatos } from '../dominio/segundo-factor';
import type { CalculadoraTotp } from './puertos/totp';

/** El paso al que corresponde el código, o null si no es de ningún paso aceptable (#62, RFC 6238). */
export function pasoDelCodigo(
  totp: CalculadoraTotp,
  secreto: Uint8Array,
  codigo: string,
  ahora: Date,
  ultimoPaso: number | null,
): number | null {
  return (
    pasosCandidatos(pasoDe(ahora), ultimoPaso).find((paso) =>
      totp.coincide(secreto, paso, codigo),
    ) ?? null
  );
}
