import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

const LARGO_NONCE = 12;
const LARGO_ETIQUETA = 16;

interface Llave {
  readonly clave: Buffer;
  readonly huella: string;
}
export interface Cifrado {
  /** Nonce, cifrado y etiqueta, juntos. */
  readonly cifrado: Uint8Array;
  /** Con qué llave se cifró. */
  readonly llave: string;
}

/** Llave de 32 bytes para un solo uso (`info`), derivada por HKDF de una variable de entorno en hexadecimal. */
export const derivarLlave = (hex: string, info: string): Buffer =>
  Buffer.from(hkdfSync('sha256', Buffer.from(hex, 'hex'), '', info, 32));

/**
 * AES-256-GCM con rotación: cifra con la llave vigente y descifra con cualquiera de las que tiene. La huella (8 bytes
 * del SHA-256 de la llave derivada) dice con cuál se cifró. El dato asociado ata lo cifrado a su dueño.
 */
export class AesGcmConLlaves {
  private readonly llaves: readonly Llave[];

  /** `llaves` en hexadecimal, vigente primero; al menos una. */
  constructor(llaves: readonly string[], info: string) {
    if (llaves.length === 0) throw new Error('Sin llave de cifrado');
    this.llaves = llaves.map((hex) => {
      const clave = derivarLlave(hex, info);
      return { clave, huella: createHash('sha256').update(clave).digest('hex').slice(0, 16) };
    });
  }

  cifrar(claro: Uint8Array, datoAsociado: string): Cifrado {
    const llave = this.llaves[0] as Llave;
    const nonce = randomBytes(LARGO_NONCE);
    const cifrador = createCipheriv('aes-256-gcm', llave.clave, nonce);
    cifrador.setAAD(Buffer.from(datoAsociado));
    const cuerpo = Buffer.concat([cifrador.update(claro), cifrador.final()]);
    return {
      cifrado: Buffer.concat([nonce, cuerpo, cifrador.getAuthTag()]),
      llave: llave.huella,
    };
  }

  /** null si la llave no está o el contenido no es de ese dueño. */
  descifrar({ cifrado, llave: huella }: Cifrado, datoAsociado: string): Uint8Array | null {
    const llave = this.llaves.find((l) => l.huella === huella);
    const datos = Buffer.from(cifrado);
    if (!llave || datos.length <= LARGO_NONCE + LARGO_ETIQUETA) return null;
    try {
      const nonce = datos.subarray(0, LARGO_NONCE);
      const descifrador = createDecipheriv('aes-256-gcm', llave.clave, nonce);
      descifrador.setAAD(Buffer.from(datoAsociado));
      descifrador.setAuthTag(datos.subarray(datos.length - LARGO_ETIQUETA));
      const cuerpo = datos.subarray(LARGO_NONCE, datos.length - LARGO_ETIQUETA);
      return Buffer.concat([descifrador.update(cuerpo), descifrador.final()]);
    } catch {
      return null;
    }
  }
}
