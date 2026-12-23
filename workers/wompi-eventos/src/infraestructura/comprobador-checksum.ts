import { type ComprobadorFirma } from '../aplicacion/puertos/comprobador-firma.js';

const codificador = new TextEncoder();

/** Checksum de los eventos de Wompi: SHA-256 del texto seguido del secreto de eventos. */
export class ComprobadorChecksum implements ComprobadorFirma {
  constructor(private readonly secreto: string) {}

  async esDeWompi(texto: string, checksum: string): Promise<boolean> {
    const resumen = await crypto.subtle.digest(
      'SHA-256',
      codificador.encode(`${texto}${this.secreto}`),
    );
    const propio = Array.from(new Uint8Array(resumen), (b) => b.toString(16).padStart(2, '0'));
    return iguales(codificador.encode(propio.join('')), codificador.encode(checksum));
  }
}

/** Recorre siempre todo: el tiempo no dice en qué letra se diferencian. */
function iguales(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diferencia = 0;
  for (const [i, byte] of a.entries()) diferencia |= byte ^ (b[i] ?? 0);
  return diferencia === 0;
}
