import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import type { CifradorSecretos, SecretoCifrado } from '../aplicacion/puertos/totp';

const INFO_HKDF = 'gesthor/totp/v1';
const LARGO_NONCE = 12;
const LARGO_ETIQUETA = 16;

interface Llave {
  readonly clave: Buffer;
  readonly huella: string;
}

/**
 * AES-256-GCM con una llave derivada por HKDF de CLAVE_CIFRADO_IDENTIDAD (ADR-0012). Guarda nonce, cifrado y
 * etiqueta juntos. El dato asociado ata el secreto a su cuenta. La huella (8 bytes del SHA-256 de la llave
 * derivada) dice con cuál se cifró, para poder rotarla con la _ANTERIOR.
 */
export class CifradorAesGcm implements CifradorSecretos {
  private readonly llaves: readonly Llave[];

  /** `llaves` en hexadecimal, vigente primero; al menos una. */
  constructor(llaves: readonly string[]) {
    if (llaves.length === 0) throw new Error('Sin llave de cifrado de identidad');
    this.llaves = llaves.map((hex) => {
      const clave = Buffer.from(hkdfSync('sha256', Buffer.from(hex, 'hex'), '', INFO_HKDF, 32));
      return { clave, huella: createHash('sha256').update(clave).digest('hex').slice(0, 16) };
    });
  }

  cifrar(secreto: Uint8Array, cuentaId: string): SecretoCifrado {
    const llave = this.llaves[0] as Llave;
    const nonce = randomBytes(LARGO_NONCE);
    const cifrador = createCipheriv('aes-256-gcm', llave.clave, nonce);
    cifrador.setAAD(datoAsociado(cuentaId));
    const cuerpo = Buffer.concat([cifrador.update(secreto), cifrador.final()]);
    return {
      cifrado: Buffer.concat([nonce, cuerpo, cifrador.getAuthTag()]),
      llave: llave.huella,
    };
  }

  descifrar(secreto: SecretoCifrado, cuentaId: string): Uint8Array | null {
    const llave = this.llaves.find((l) => l.huella === secreto.llave);
    const datos = Buffer.from(secreto.cifrado);
    if (!llave || datos.length <= LARGO_NONCE + LARGO_ETIQUETA) return null;
    try {
      const descifrador = createDecipheriv(
        'aes-256-gcm',
        llave.clave,
        datos.subarray(0, LARGO_NONCE),
      );
      descifrador.setAAD(datoAsociado(cuentaId));
      descifrador.setAuthTag(datos.subarray(datos.length - LARGO_ETIQUETA));
      const cuerpo = datos.subarray(LARGO_NONCE, datos.length - LARGO_ETIQUETA);
      return Buffer.concat([descifrador.update(cuerpo), descifrador.final()]);
    } catch {
      return null;
    }
  }
}

const datoAsociado = (cuentaId: string): Buffer => Buffer.from(`gesthor:totp:v1:${cuentaId}`);
