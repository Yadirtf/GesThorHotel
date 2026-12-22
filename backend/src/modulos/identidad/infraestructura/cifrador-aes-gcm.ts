import { AesGcmConLlaves } from '../../../compartido/infraestructura/cifrado/aes-gcm-con-llaves';
import type { CifradorSecretos, SecretoCifrado } from '../aplicacion/puertos/totp';

/** Cifra el secreto de la verificación en dos pasos con CLAVE_CIFRADO_IDENTIDAD, atado a su cuenta (ADR-0012). */
export class CifradorAesGcm implements CifradorSecretos {
  private readonly aes: AesGcmConLlaves;

  /** `llaves` en hexadecimal, vigente primero; al menos una. */
  constructor(llaves: readonly string[]) {
    this.aes = new AesGcmConLlaves(llaves, 'gesthor/totp/v1');
  }

  cifrar(secreto: Uint8Array, cuentaId: string): SecretoCifrado {
    return this.aes.cifrar(secreto, datoAsociado(cuentaId));
  }

  descifrar(secreto: SecretoCifrado, cuentaId: string): Uint8Array | null {
    return this.aes.descifrar(secreto, datoAsociado(cuentaId));
  }
}

const datoAsociado = (cuentaId: string): string => `gesthor:totp:v1:${cuentaId}`;
