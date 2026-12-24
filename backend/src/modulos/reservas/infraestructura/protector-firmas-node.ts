import { Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AesGcmConLlaves } from '../../../compartido/infraestructura/cifrado/aes-gcm-con-llaves';
import type {
  AtaduraDeFirma,
  ContenidoFirmado,
  FirmaCifrada,
  ProtectorFirmas,
} from '../aplicacion/puertos/firmas';
import { type HojaDeLlegada, hojaEnOrden } from '../dominio/hoja-de-llegada';

/** Con una subllave propia de CLAVE_DATOS_HUESPEDES (ADR-0032): la de los documentos no abre las firmas. */
export class ProtectorFirmasNode implements ProtectorFirmas {
  private readonly registro = new Logger('Firmas');
  private readonly aes: AesGcmConLlaves;

  /** `llaves` en hexadecimal, vigente primero; al menos una. */
  constructor(llaves: readonly string[]) {
    this.aes = new AesGcmConLlaves(llaves, 'gesthor/firma-llegada/cifrado/v1');
  }

  proteger(contenido: ContenidoFirmado, de: AtaduraDeFirma): FirmaCifrada {
    return this.aes.cifrar(Buffer.from(JSON.stringify(contenido)), atadura(de));
  }

  descubrir(cifrada: FirmaCifrada, de: AtaduraDeFirma): ContenidoFirmado | null {
    const claro = this.aes.descifrar(cifrada, atadura(de));
    if (!claro) {
      this.registro.error(
        `Una firma no se pudo abrir: falta su llave (${cifrada.llave}) o alguien la alteró. Llegada ${de.llegadaId}`,
      );
      return null;
    }
    // Autenticado: es exactamente lo que se cifró.
    return JSON.parse(Buffer.from(claro).toString()) as ContenidoFirmado;
  }

  huella(hoja: HojaDeLlegada): string {
    return createHash('sha256')
      .update(`gesthor:hoja-llegada\n${hojaEnOrden(hoja)}`)
      .digest('hex');
  }
}

const atadura = ({ empresaId, sedeId, llegadaId, huespedId }: AtaduraDeFirma): string =>
  `gesthor:firma-llegada:v1:${empresaId}:${sedeId}:${llegadaId}:${huespedId}`;
